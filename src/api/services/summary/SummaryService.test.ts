import { maxDuration } from "@/app/page";
import { commentSummary } from "@/mock/summary";
import { customProvider } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  mock,
  spyOn,
  test,
} from "bun:test";
import type { TCommentItem } from "../hackernews/types";
import type { NewSummary } from "../storage";
import { SUMMARY_MODEL } from "./model";
import type { CommentSummary, SummaryRecord } from "./schema";
import { GENERATION_TIMEOUT_MS, SummaryService } from "./SummaryService";

const story = {
  by: "alice",
  descendants: 2,
  id: 101,
  kids: [201, 202],
  score: 10,
  time: 1700000000,
  title: "Title",
  type: "story",
};

const comment = (id: number, text: string): TCommentItem => ({
  id,
  parent: 101,
  depth: 0,
  by: "bob",
  text,
});

const comments = [comment(201, "One comment"), comment(202, "Another comment")];

const answer: CommentSummary = {
  summary: ["A paragraph."],
  sentiment: { label: "neutral", reason: "Balanced." },
  keyInsights: [{ text: "A point.", commentIds: [201, 202] }],
  disagreements: [],
  commentParaphrases: [
    { commentId: 201, paraphrase: "Says one thing." },
    { commentId: 202, paraphrase: "Says another." },
  ],
};

/** Makes the service's model give `output`, with the gateway's metadata. */
function mockModel({
  output = answer,
  gateway = { cost: "0.0045405" },
}: { output?: unknown; gateway?: Record<string, unknown> | null } = {}) {
  const model = new MockLanguageModelV4({
    doGenerate: async () => ({
      content: [{ type: "text", text: JSON.stringify(output) }],
      finishReason: { unified: "stop", raw: undefined },
      usage: {
        inputTokens: {
          total: 1200,
          noCache: 1200,
          cacheRead: undefined,
          cacheWrite: undefined,
        },
        outputTokens: { total: 345, text: 45, reasoning: 300 },
      },
      providerMetadata: gateway
        ? ({ gateway } as Record<string, Record<string, string>>)
        : undefined,
      warnings: [],
    }),
  });
  // Resolves the gateway model string to the mock, so nothing leaves the test.
  globalThis.AI_SDK_DEFAULT_PROVIDER = customProvider({
    languageModels: { [SUMMARY_MODEL]: model },
  });
  return model;
}

const fakeStore = () => ({
  getSentiments: mock(async () => new Map()),
  getSummary: mock(async () => undefined),
  saveSummary: mock(async (saved: NewSummary) => void saved),
});

let consoleError: ReturnType<typeof spyOn>;
let consoleWarn: ReturnType<typeof spyOn>;

beforeEach(() => {
  consoleError = spyOn(console, "error").mockImplementation(() => {});
  consoleWarn = spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  consoleError.mockRestore();
  consoleWarn.mockRestore();
  globalThis.AI_SDK_DEFAULT_PROVIDER = undefined;
});

describe("SummaryService", () => {
  test("returns the stored summary for the story", async () => {
    const record: SummaryRecord = {
      content: commentSummary,
      model: "old/model",
      createdAt: new Date("2026-12-30T08:00:00Z"),
      commentCount: 42,
    };
    const store = {
      ...fakeStore(),
      getSummary: mock(async (storyId: number) =>
        storyId === 101 ? record : undefined,
      ),
    };
    const service = new SummaryService(store);

    expect(await service.getCachedSummary(101)).toEqual(record);
    expect(await service.getCachedSummary(102)).toBeUndefined();
  });

  test("returns a new summary with its model, comment count and creation time", async () => {
    mockModel();
    const before = Date.now();

    const result = await new SummaryService(fakeStore()).getSummary(
      story,
      comments,
    );

    expect(result).toEqual({
      content: answer,
      model: SUMMARY_MODEL,
      commentCount: 2,
      createdAt: expect.any(Date),
    });
    expect(result!.createdAt.getTime()).toBeGreaterThanOrEqual(before);
    expect(result!.createdAt.getTime()).toBeLessThanOrEqual(Date.now());
  });

  test("saves the summary with its model, comment count, tokens and cost", async () => {
    const model = mockModel();
    const store = fakeStore();

    const result = await new SummaryService(store).getSummary(story, comments);

    expect(result?.content).toEqual(answer);
    expect(model.doGenerateCalls).toHaveLength(1);
    expect(store.saveSummary).toHaveBeenCalledWith({
      storyId: 101,
      content: answer,
      model: SUMMARY_MODEL,
      commentCount: 2,
      inputTokens: 1200,
      outputTokens: 345,
      reasoningTokens: 300,
      costUsd: "0.0045405",
    });
  });

  test.each([
    ["no gateway metadata", null],
    ["no cost", {}],
    ["a number for the cost", { cost: 0.01 }],
    ["an empty cost", { cost: "" }],
    ["a cost that isn't a number", { cost: "free" }],
    ["a negative cost", { cost: "-1" }],
    ["an absurdly large cost", { cost: "1e999999" }],
  ])("saves a null cost given %s", async (_, gateway) => {
    mockModel({ gateway });
    const store = fakeStore();

    const result = await new SummaryService(store).getSummary(story, comments);

    expect(result?.content).toEqual(answer);
    expect(store.saveSummary.mock.calls[0][0].costUsd).toBeNull();
  });

  test("saves and returns only references to comments it sent", async () => {
    // About 1,000 tokens each, so that only some fit within the limit.
    const oversized = Array.from({ length: 150 }, (_, i) =>
      comment(1000 + i, "x".repeat(2938)),
    );
    mockModel({
      output: {
        ...answer,
        keyInsights: [
          // 1149 was fetched but doesn't fit, and 5 doesn't exist.
          { text: "Kept.", commentIds: [1000, 1149, 5, 1000] },
          { text: "Dropped.", commentIds: [1149] },
        ],
        disagreements: [
          {
            question: "Kept?",
            sides: [
              { name: "Yes", argument: "Yes.", commentIds: [1001, 1149] },
              { name: "No", argument: "No.", commentIds: [5, 1002] },
            ],
          },
          {
            question: "Dropped?",
            sides: [
              { name: "Yes", argument: "Yes.", commentIds: [1003] },
              { name: "No", argument: "No.", commentIds: [1149] },
            ],
          },
        ],
        commentParaphrases: [1000, 1001, 1002, 1003, 1149, 5].map(
          (commentId) => ({ commentId, paraphrase: "A line." }),
        ),
      },
    });
    const store = fakeStore();

    const result = await new SummaryService(store).getSummary(story, oversized);

    const saved = store.saveSummary.mock.calls[0][0];
    expect(saved.content.keyInsights).toEqual([
      { text: "Kept.", commentIds: [1000] },
    ]);
    expect(saved.content.disagreements).toEqual([
      {
        question: "Kept?",
        sides: [
          { name: "Yes", argument: "Yes.", commentIds: [1001] },
          { name: "No", argument: "No.", commentIds: [1002] },
        ],
      },
    ]);
    expect(
      saved.content.commentParaphrases.map(({ commentId }) => commentId),
    ).toEqual([1000, 1001, 1002]);
    expect(consoleWarn).not.toHaveBeenCalled();
    expect(result?.content).toBe(saved.content);
    expect(result?.commentCount).toBe(saved.commentCount);
    expect(saved.commentCount).toBeGreaterThan(0);
    expect(saved.commentCount).toBeLessThan(oversized.length);
  });

  test("fails when no insight has a reference to a comment it sent", async () => {
    mockModel({
      output: {
        ...answer,
        keyInsights: [
          { text: "Invented.", commentIds: [5] },
          { text: "Unreferenced.", commentIds: [] },
        ],
      },
    });
    const store = fakeStore();

    const result = await new SummaryService(store).getSummary(story, comments);

    expect(result).toBeUndefined();
    expect(store.saveSummary).not.toHaveBeenCalled();
    expect(consoleError).toHaveBeenCalled();
  });

  test("saves a summary for which the model offered no insights", async () => {
    mockModel({ output: { ...answer, keyInsights: [] } });
    const store = fakeStore();

    const result = await new SummaryService(store).getSummary(story, comments);

    expect(result?.content.keyInsights).toEqual([]);
    expect(store.saveSummary).toHaveBeenCalledTimes(1);
  });

  test("warns, but still saves, when every disagreement is dropped", async () => {
    mockModel({
      output: {
        ...answer,
        disagreements: [
          {
            question: "Invented?",
            sides: [
              { name: "Yes", argument: "Yes.", commentIds: [201] },
              { name: "No", argument: "No.", commentIds: [5] },
            ],
          },
        ],
      },
    });
    const store = fakeStore();

    const result = await new SummaryService(store).getSummary(story, comments);

    expect(result?.content).toEqual(answer);
    expect(store.saveSummary).toHaveBeenCalledTimes(1);
    expect(consoleWarn).toHaveBeenCalledTimes(1);
    expect(consoleError).not.toHaveBeenCalled();
  });

  test("doesn't warn when the model offered no disagreements", async () => {
    mockModel();

    await new SummaryService(fakeStore()).getSummary(story, comments);

    expect(consoleWarn).not.toHaveBeenCalled();
  });

  test("gives up on the model before the page's time limit", () => {
    expect(GENERATION_TIMEOUT_MS).toBeLessThan(maxDuration * 1000);
  });

  test("saves nothing when the model call times out", async () => {
    // Fire the timeout right away instead of after the real delay.
    const timeout = spyOn(AbortSignal, "timeout").mockImplementation(() => {
      const controller = new AbortController();
      setTimeout(
        () => controller.abort(new DOMException("timed out", "TimeoutError")),
        10,
      );
      return controller.signal;
    });
    const model = mockModel();
    // Never settles unless the signal aborts.
    model.doGenerate = ({ abortSignal }) =>
      new Promise((_, reject) => {
        abortSignal?.addEventListener("abort", () =>
          reject(abortSignal.reason),
        );
      });
    const store = fakeStore();

    try {
      const service = new SummaryService(store);

      expect(await service.getSummary(story, comments)).toBeUndefined();
      expect(timeout).toHaveBeenCalledWith(GENERATION_TIMEOUT_MS);
      expect(store.saveSummary).not.toHaveBeenCalled();
      expect(consoleError).toHaveBeenCalledWith(
        "Error generating summary:",
        "timed out",
      );
    } finally {
      timeout.mockRestore();
    }
  }, 1000);

  test("saves nothing when the model's answer isn't in the format", async () => {
    mockModel({ output: { ...answer, disagreements: undefined } });
    const store = fakeStore();

    const result = await new SummaryService(store).getSummary(story, comments);

    expect(result).toBeUndefined();
    expect(store.saveSummary).not.toHaveBeenCalled();
    expect(consoleError).toHaveBeenCalled();
  });
});
