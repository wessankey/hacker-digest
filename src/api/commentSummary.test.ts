import { bestStoriesMock } from "@/mock/bestStories";
import { runInNewProcess } from "@/test/runInNewProcess";
import { describe, expect, test } from "bun:test";

describe("mock mode", () => {
  test("lists and opens every story with no database or Firebase variables set", () => {
    // Opens each story through the server action, after listing them as the home
    // page does.
    const script = `
      const { fetchCommentSummary } = await import("./src/api/commentSummary");
      const { listStories } = await import("./src/api/listStories");
      const { createProvider } = await import("./src/api/services/hackernews");
      const { createSummaryService } = await import("./src/api/services/summary");
      const { stories } = await listStories({
        provider: createProvider(),
        summaryService: createSummaryService(),
      });
      const opened = [];
      for (const { id, sentiment } of stories) {
        opened.push({ id, listed: sentiment, record: await fetchCommentSummary(id) });
      }
      console.log(JSON.stringify(opened));
    `;

    const result = runInNewProcess(script, { ENVIRONMENT: "development" });

    expect(result.exitCode, result.stderr).toBe(0);
    const opened: {
      id: number;
      listed?: string;
      record: {
        content: {
          sentiment: { label: string };
          keyInsights: { commentIds: number[] }[];
          commentParaphrases: { commentId: number }[];
        };
      };
    }[] = JSON.parse(result.stdout);
    expect(opened.map(({ id }) => id)).toEqual(
      bestStoriesMock.map(({ id }) => id),
    );
    expect(new Set(opened.map(({ listed }) => listed))).toEqual(
      new Set(["positive", "neutral", "negative", undefined]),
    );
    for (const { listed, record } of opened) {
      const { sentiment } = record.content;
      expect(listed ?? sentiment.label).toBe(sentiment.label);
    }
    // The model occasionally leaves out the paraphrase of a referenced comment.
    const lacksParaphrase = opened.some(({ record: { content } }) =>
      content.keyInsights
        .flatMap(({ commentIds }) => commentIds)
        .some(
          (id) =>
            !content.commentParaphrases.some(
              ({ commentId }) => commentId === id,
            ),
        ),
    );
    expect(lacksParaphrase).toBe(true);
  });
});
