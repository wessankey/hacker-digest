import { bestStoriesMock } from "@/mock/bestStories";
import { commentSummary } from "@/mock/summary";
import { runInNewProcess } from "@/test/runInNewProcess";
import { describe, expect, test } from "bun:test";

describe("mock mode", () => {
  test("opens a summary with no database or Firebase variables set", () => {
    const script = `
      const { fetchCommentSummary } = await import("./src/api/commentSummary");
      const result = await fetchCommentSummary(${bestStoriesMock[0].id});
      console.log(JSON.stringify(result));
    `;

    const result = runInNewProcess(script, { ENVIRONMENT: "development" });

    expect(result.exitCode, result.stderr).toBe(0);
    expect(JSON.parse(result.stdout)).toEqual({
      status: "summary",
      summary: commentSummary,
    });
  });
});

describe("with the live services", () => {
  test("refreshes an outdated summary through Next's `after`", () => {
    const script = `
      const tasks = [];
      Bun.plugin({
        name: "next-server",
        setup: (build) =>
          void build.module("next/server", () => ({
            exports: { after: (task) => void tasks.push(task) },
            loader: "object",
          })),
      });

      const { neonConfig } = await import("@neondatabase/serverless");
      const queries = [];
      neonConfig.fetchFunction = async (_, init) => {
        const { query } = JSON.parse(init.body);
        queries.push(query.split(" ").slice(0, 3).join(" "));
        const isRead = query.startsWith("select");
        return Response.json({
          command: isRead ? "SELECT" : "INSERT",
          rowCount: isRead ? 1 : 0,
          fields: isRead
            ? [
                { name: "content", dataTypeID: 3802 },
                { name: "story_comment_count", dataTypeID: 23 },
                { name: "comment_count", dataTypeID: 23 },
              ]
            : [{ name: "token", dataTypeID: 2950 }],
          // No row for the claim: another request holds it.
          rows: isRead
            ? [[${JSON.stringify(JSON.stringify(commentSummary))}, "60", "50"]]
            : [],
        });
      };
      // Hacker News's answer.
      globalThis.fetch = async () =>
        Response.json({
          by: "alice",
          descendants: 90,
          id: 101,
          kids: [201],
          score: 1,
          time: Math.floor(Date.now() / 1000) - 3600,
          title: "Title",
          type: "story",
        });

      const { fetchCommentSummary } = await import("./src/api/commentSummary");
      const result = await fetchCommentSummary(101);
      const before = [...queries];
      await Promise.all(tasks.map((task) => task()));
      console.log(
        JSON.stringify({
          result,
          tasks: tasks.length,
          before: before.length,
          refresh: queries.slice(before.length),
        }),
      );
    `;

    const result = runInNewProcess(script, {
      ENVIRONMENT: "",
      DATABASE_URL: "postgresql://user:password@pooled.example.test/app",
    });

    expect(result.exitCode, result.stderr).toBe(0);
    expect(JSON.parse(result.stdout)).toEqual({
      result: { status: "summary", summary: commentSummary },
      tasks: 1,
      // Only the read of the saved summary comes before the response.
      before: 1,
      refresh: ['insert into "summary_claims"'],
    });
  });
});
