import { commentSummary } from "@/mock/summary";
import { customProvider } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { afterEach, describe, expect, mock, test } from "bun:test";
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

const comments = [
  { by: "bob", id: 201, parent: 101, text: "One comment" },
  { by: "carol", id: 202, parent: 101, text: "Another comment" },
];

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
    const store = {
      getSummary: mock(async () => undefined),
      saveSummary: mock(async (saved: NewSummary) => void saved),
    };

    await new SummaryService(store).getSummary(story, comments);

    expect(model.doGenerateCalls).toHaveLength(1);
    expect(store.saveSummary).toHaveBeenCalledWith({
      storyId: 101,
      content: commentSummary,
      model: "openai/gpt-4o-mini",
      commentCount: 2,
    });
  });
});
