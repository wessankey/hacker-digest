import { commentSummary } from "@/mock/summary";
import { runInNewProcess } from "@/test/runInNewProcess";
import { describe, expect, test } from "bun:test";

// Each test runs in a new process: the exported store keeps its connection, and
// neonConfig is global.
describe("summaryStore", () => {
  test("queries the DATABASE_URL database over Neon's HTTP driver", () => {
    const url = "postgresql://user:password@pooled.example.test/app";
    // The stub answers in place of Neon's endpoint, so nothing is sent.
    const script = `
      const { neonConfig } = await import("@neondatabase/serverless");
      const connections = [];
      neonConfig.fetchFunction = async (_, init) => {
        // The driver appends its own query parameters.
        const connection = init.headers["Neon-Connection-String"];
        connections.push(connection.split("?")[0]);
        return Response.json({
          command: "SELECT",
          rowCount: 1,
          fields: [
            { name: "content", dataTypeID: 3802 },
            { name: "story_comment_count", dataTypeID: 23 },
            { name: "comment_count", dataTypeID: 23 },
          ],
          rows: [[${JSON.stringify(JSON.stringify(commentSummary))}, "90", "7"]],
        });
      };
      const { summaryStore } = await import("./src/api/services/storage");
      const summary = await summaryStore.getSummary(101);
      console.log(JSON.stringify({ connections, summary }));
    `;

    const result = runInNewProcess(script, {
      DATABASE_URL: url,
      DATABASE_URL_UNPOOLED:
        "postgresql://user:password@direct.example.test/app",
    });

    expect(result.exitCode, result.stderr).toBe(0);
    expect(JSON.parse(result.stdout)).toEqual({
      connections: [url],
      summary: { content: commentSummary, storyCommentCount: 90 },
    });
  });

  test("rejects with a clear error when DATABASE_URL is not set", () => {
    const script = `
      const { summaryStore } = await import("./src/api/services/storage");
      await summaryStore.getSummary(101).then(
        () => console.log("resolved"),
        (error) => console.log(error.message),
      );
    `;

    const result = runInNewProcess(script, {});

    expect(result.exitCode, result.stderr).toBe(0);
    expect(result.stdout.trim()).toBe(
      "DATABASE_URL is not set. It is required to read and save summaries.",
    );
  });
});
