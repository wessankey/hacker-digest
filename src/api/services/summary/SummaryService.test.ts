import { commentSummary } from "@/mock/summary";
import { customProvider } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { afterEach, describe, expect, mock, test } from "bun:test";
import type { TCommentItem } from "../hackernews/types";
import type { NewSummary } from "../storage";
import { SummaryService } from "./SummaryService";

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

/** Makes the service's model answer with `commentSummary`. */
function mockModel() {
  const model = new MockLanguageModelV4({
    doGenerate: async () => ({
      content: [{ type: "text", text: JSON.stringify(commentSummary) }],
      finishReason: { unified: "stop", raw: undefined },
      usage: {
        inputTokens: {
          total: 1,
          noCache: 1,
          cacheRead: undefined,
          cacheWrite: undefined,
        },
        outputTokens: { total: 1, text: 1, reasoning: undefined },
      },
      warnings: [],
    }),
  });
  // Resolves the gateway model string to the mock, so nothing leaves the test.
  globalThis.AI_SDK_DEFAULT_PROVIDER = customProvider({
    languageModels: { "openai/gpt-4o-mini": model },
  });
  return model;
}

const fakeStore = () => ({
  getSummary: mock(async () => undefined),
  saveSummary: mock(async (saved: NewSummary) => void saved),
});

afterEach(() => {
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
    const service = new SummaryService(store);

    expect(await service.getCachedSummary(101)).toEqual(commentSummary);
    expect(await service.getCachedSummary(102)).toBeUndefined();
  });

  test("saves the model it called and the number of comments it sent", async () => {
    const model = mockModel();
    const store = fakeStore();

    await new SummaryService(store).getSummary(story, comments);

    expect(model.doGenerateCalls).toHaveLength(1);
    expect(store.saveSummary).toHaveBeenCalledWith({
      storyId: 101,
      content: commentSummary,
      model: "openai/gpt-4o-mini",
      commentCount: 2,
    });
  });

  test("counts only the comments that fit in the prompt", async () => {
    const model = mockModel();
    const store = fakeStore();
    // About 1,000 tokens each, so that only some fit within the limit.
    const oversized = Array.from({ length: 150 }, (_, i) =>
      comment(1000 + i, "x".repeat(2938)),
    );

    await new SummaryService(store).getSummary(story, oversized);

    const prompt = JSON.stringify(model.doGenerateCalls[0].prompt);
    const sent = prompt.match(/\\"id\\":/g)?.length ?? 0;
    expect(sent).toBeGreaterThan(0);
    expect(sent).toBeLessThan(oversized.length);
    expect(store.saveSummary.mock.calls[0][0].commentCount).toBe(sent);
  });
});
