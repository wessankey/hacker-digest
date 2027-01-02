import { bestStoriesMock } from "@/mock/bestStories";
import { commentSummary } from "@/mock/summary";
import { runInNewProcess } from "@/test/runInNewProcess";
import { describe, expect, test } from "bun:test";

describe("mock mode", () => {
  test("opens a summary with no database, secret or Firebase variables set", () => {
    const script = `
      const { fetchCommentSummary } = await import("./src/api/commentSummary");
      const summary = await fetchCommentSummary(${bestStoriesMock[0].id});
      console.log(JSON.stringify(summary));
    `;

    const result = runInNewProcess(script, { ENVIRONMENT: "development" });

    expect(result.exitCode, result.stderr).toBe(0);
    expect(JSON.parse(result.stdout)).toEqual({
      status: "summary",
      summary: commentSummary,
    });
  });
});
