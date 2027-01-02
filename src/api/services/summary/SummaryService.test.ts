import { maxDuration } from "@/app/page";
import { commentSummary } from "@/mock/summary";
import { createTestDatabase } from "@/test/createTestDatabase";
import { createGateway, customProvider } from "ai";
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
import { requestCommentSummary } from "../../requestCommentSummary";
import type { Admission } from "../limits";
import { createSummaryLimits } from "../limits/SummaryLimits";
import { createSummaryStore, type NewSummary } from "../storage";
import { dailySpend, dailyVisitorSummaries } from "../storage/schema";
import { createUsageStore } from "../storage/usage";
import { SUMMARY_MODEL } from "./model";
import { type CommentSummary, type SummaryResult, unavailable } from "./schema";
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
  getSummary: mock(async () => undefined),
  saveSummary: mock(async (saved: NewSummary) => void saved),
});

/** Limits that admit every call, or refuse it for the given reason. */
function fakeLimits(refused?: "daily-cap" | "visitor-limit") {
  const reservation = {
    settle: mock(async (costUsd: string) => void costUsd),
    release: mock(async () => {}),
  };
  return {
    ...reservation,
    admit: mock(async (): Promise<Admission> =>
      refused ? { refused } : { reservation },
    ),
  };
}

const found = (summary: CommentSummary): SummaryResult => ({
  status: "summary",
  summary,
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
    const store = {
      getSummary: mock(async (storyId: number) =>
        storyId === 101 ? commentSummary : undefined,
      ),
      saveSummary: mock(async () => {}),
    };
    const service = new SummaryService(store, fakeLimits());

    expect(await service.getCachedSummary(101)).toEqual(commentSummary);
    expect(await service.getCachedSummary(102)).toBeUndefined();
  });

  test("saves the summary with its model, comment count, tokens and cost", async () => {
    const model = mockModel();
    const store = fakeStore();

    const result = await new SummaryService(store, fakeLimits()).getSummary(
      story,
      comments,
    );

    expect(result).toEqual(found(answer));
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

    const result = await new SummaryService(store, fakeLimits()).getSummary(
      story,
      comments,
    );

    expect(result).toEqual(found(answer));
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

    const result = await new SummaryService(store, fakeLimits()).getSummary(
      story,
      oversized,
    );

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
    expect(result).toEqual(found(saved.content));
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

    const result = await new SummaryService(store, fakeLimits()).getSummary(
      story,
      comments,
    );

    expect(result).toEqual(unavailable("failure"));
    expect(store.saveSummary).not.toHaveBeenCalled();
    expect(consoleError).toHaveBeenCalled();
  });

  test("saves a summary for which the model offered no insights", async () => {
    mockModel({ output: { ...answer, keyInsights: [] } });
    const store = fakeStore();

    const result = await new SummaryService(store, fakeLimits()).getSummary(
      story,
      comments,
    );

    expect(result).toEqual(
      found({ ...answer, keyInsights: [], commentParaphrases: [] }),
    );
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

    const result = await new SummaryService(store, fakeLimits()).getSummary(
      story,
      comments,
    );

    expect(result).toEqual(found(answer));
    expect(store.saveSummary).toHaveBeenCalledTimes(1);
    expect(consoleWarn).toHaveBeenCalledTimes(1);
    expect(consoleError).not.toHaveBeenCalled();
  });

  test("doesn't warn when the model offered no disagreements", async () => {
    mockModel();

    await new SummaryService(fakeStore(), fakeLimits()).getSummary(
      story,
      comments,
    );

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
      const limits = fakeLimits();
      const service = new SummaryService(store, limits);

      expect(await service.getSummary(story, comments)).toEqual(
        unavailable("failure"),
      );
      expect(timeout).toHaveBeenCalledWith(GENERATION_TIMEOUT_MS);
      expect(store.saveSummary).not.toHaveBeenCalled();
      // The cost is unknown, so what was reserved stays counted.
      expect(limits.settle).not.toHaveBeenCalled();
      expect(limits.release).not.toHaveBeenCalled();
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

    const result = await new SummaryService(store, fakeLimits()).getSummary(
      story,
      comments,
    );

    expect(result).toEqual(unavailable("failure"));
    expect(store.saveSummary).not.toHaveBeenCalled();
    expect(consoleError).toHaveBeenCalled();
  });
});

/** Makes the real gateway client, and only its network, answer in order. */
function mockGatewayResponses(...responses: [status: number, type: string][]) {
  const fetch = mock(async () => {
    const [status, type] = responses.shift()!;
    return Response.json(
      { error: { message: `Answered ${status}`, type } },
      // Retry without the usual delay.
      { status, headers: { "retry-after-ms": "1" } },
    );
  });
  globalThis.AI_SDK_DEFAULT_PROVIDER = createGateway({
    apiKey: "test",
    fetch: fetch as unknown as typeof globalThis.fetch,
  });
  return fetch;
}

describe("limits on new summaries", () => {
  test.each(["daily-cap", "visitor-limit"] as const)(
    "makes no AI call when refused for %s",
    async (reason) => {
      const model = mockModel();
      const store = fakeStore();

      const result = await new SummaryService(
        store,
        fakeLimits(reason),
      ).getSummary(story, comments);

      expect(result).toEqual(unavailable(reason));
      expect(model.doGenerateCalls).toHaveLength(0);
      expect(store.saveSummary).not.toHaveBeenCalled();
    },
  );

  test("makes no AI call when the limits can't be checked", async () => {
    const model = mockModel();
    const limits = fakeLimits();
    limits.admit.mockRejectedValue(new Error("database down"));

    const result = await new SummaryService(fakeStore(), limits).getSummary(
      story,
      comments,
    );

    expect(result).toEqual(unavailable("failure"));
    expect(model.doGenerateCalls).toHaveLength(0);
    expect(consoleError).toHaveBeenCalledWith(
      "Error checking the summary limits:",
      "database down",
    );
  });

  test.each<[string, unknown]>([
    ["a saved summary", answer],
    ["an answer not in the format", { ...answer, disagreements: undefined }],
    [
      "an answer without a known reference",
      { ...answer, keyInsights: [{ text: "Invented.", commentIds: [5] }] },
    ],
  ])("counts the actual cost of %s", async (_, output) => {
    mockModel({ output });
    const limits = fakeLimits();

    await new SummaryService(fakeStore(), limits).getSummary(story, comments);

    expect(limits.settle.mock.calls).toEqual([["0.0045405"]]);
    expect(limits.release).not.toHaveBeenCalled();
  });

  test("counts the cost even if saving the summary fails", async () => {
    mockModel();
    const limits = fakeLimits();
    const store = fakeStore();
    store.saveSummary.mockRejectedValue(new Error("database down"));

    await expect(
      new SummaryService(store, limits).getSummary(story, comments),
    ).rejects.toThrow("database down");
    expect(limits.settle).toHaveBeenCalledTimes(1);
  });

  test("keeps the reservation when the cost isn't reported", async () => {
    mockModel({ gateway: null });
    const limits = fakeLimits();

    const result = await new SummaryService(fakeStore(), limits).getSummary(
      story,
      comments,
    );

    expect(result).toEqual(found(answer));
    expect(limits.settle).not.toHaveBeenCalled();
    expect(limits.release).not.toHaveBeenCalled();
  });

  test.each<[string, [number, string][]]>([
    ["at once", [[402, "quota_for_entity_exceeded"]]],
    [
      "on a retry",
      [
        [503, "internal_server_error"],
        [402, "quota_for_entity_exceeded"],
      ],
    ],
  ])(
    "gives everything back when the gateway's budget refuses %s",
    async (_, responses) => {
      const attempts = responses.length;
      const fetch = mockGatewayResponses(...responses);
      const limits = fakeLimits();

      const result = await new SummaryService(fakeStore(), limits).getSummary(
        story,
        comments,
      );

      expect(result).toEqual(unavailable("monthly-budget"));
      expect(fetch).toHaveBeenCalledTimes(attempts);
      expect(limits.release).toHaveBeenCalledTimes(1);
      expect(limits.settle).not.toHaveBeenCalled();
    },
  );

  test("keeps everything counted for any other gateway error", async () => {
    mockGatewayResponses([403, "forbidden"]);
    const limits = fakeLimits();

    const result = await new SummaryService(fakeStore(), limits).getSummary(
      story,
      comments,
    );

    expect(result).toEqual(unavailable("failure"));
    expect(limits.release).not.toHaveBeenCalled();
    expect(limits.settle).not.toHaveBeenCalled();
  });
});

describe("with the real limits and storage", () => {
  test("new summaries pause until the next day while saved ones open", async () => {
    const { db, close } = await createTestDatabase();
    const log = spyOn(console, "log").mockImplementation(() => {});
    try {
      const model = mockModel({ gateway: { cost: "0.6" } });
      let clock = new Date("2026-03-10T12:00:00Z");
      let ip = "203.0.113.1";
      const request = (storyId: number) =>
        requestCommentSummary(storyId, {
          provider: {
            getStory: async (id) => ({ ...story, id }),
            getComments: async () => comments,
          },
          summaryService: new SummaryService(
            createSummaryStore(() => db),
            createSummaryLimits({
              store: createUsageStore(() => db),
              getIpHeader: async () => ip,
              getSecret: () => "secret",
              now: () => clock,
            }),
          ),
        });

      // The daily cap: $1.20 after two summaries.
      expect(await request(1)).toEqual(found(answer));
      expect(await request(2)).toEqual(found(answer));
      expect(await request(3)).toEqual(unavailable("daily-cap"));
      expect(await request(1)).toEqual(found(answer));
      expect(model.doGenerateCalls).toHaveLength(2);

      // The visitor limit, on the next day.
      clock = new Date("2026-03-11T00:00:00Z");
      mockModel({ gateway: { cost: "0.01" } });
      for (const id of [3, 4, 5, 6, 7]) {
        expect(await request(id)).toEqual(found(answer));
      }
      expect(await request(8)).toEqual(unavailable("visitor-limit"));
      expect(await request(1)).toEqual(found(answer));
      ip = "203.0.113.2";
      expect(await request(8)).toEqual(found(answer));

      const spent = await db.select().from(dailySpend).orderBy(dailySpend.day);
      expect(spent.map((row) => Number(row.spentUsd))).toEqual([1.2, 0.06]);
      const visitors = await db.select().from(dailyVisitorSummaries);
      expect(visitors.map((row) => row.summaryCount).toSorted()).toEqual([
        1, 2, 5,
      ]);
    } finally {
      log.mockRestore();
      await close();
    }
  }, 30_000);
});
