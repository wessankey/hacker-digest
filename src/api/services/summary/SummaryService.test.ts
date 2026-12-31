import { customProvider } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { afterEach, describe, expect, mock, test } from "bun:test";
import type { NewSummary } from "../storage";
import type { CommentSummary } from "./schema";
import { SummaryService } from "./SummaryService";

const summary: CommentSummary = {
  summary: ["First.", "Second."],
  keyInsights: ["One", "Two", "Three"],
  sentiment: "neutral",
  justification: "Balanced.",
};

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
  test("saves the model it called and the number of comments it sent", async () => {
    const model = new MockLanguageModelV4({
      doGenerate: async () => ({
        content: [{ type: "text", text: JSON.stringify(summary) }],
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
      content: summary,
      model: "openai/gpt-4o-mini",
      commentCount: 2,
    });
  });
});
