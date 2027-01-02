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

  /** The SQL that `call` sends, given a stub that answers with `rows`. */
  const statementsOf = (call: string, rows: unknown[][]) => {
    const script = `
      const { neonConfig } = await import("@neondatabase/serverless");
      const statements = [];
      neonConfig.fetchFunction = async (_, init) => {
        statements.push(JSON.parse(init.body).query);
        return Response.json({
          command: "INSERT",
          rowCount: 1,
          fields: [{ name: "value", dataTypeID: 25 }],
          rows: ${JSON.stringify(rows)},
        });
      };
      const { summaryStore } = await import("./src/api/services/storage");
      const result = await summaryStore.${call};
      console.log(JSON.stringify({ statements, result }));
    `;
    const result = runInNewProcess(script, {
      DATABASE_URL: "postgresql://user:password@pooled.example.test/app",
    });
    expect(result.exitCode, result.stderr).toBe(0);
    return JSON.parse(result.stdout) as {
      statements: string[];
      result: unknown;
    };
  };

  test("claims a story with one statement", () => {
    const { statements, result } = statementsOf("claimStory(101)", [["x"]]);

    expect(statements).toHaveLength(1);
    expect(statements[0]).toStartWith('insert into "summary_claims"');
    expect(statements[0]).toContain("on conflict");
    expect(result).toBeString();
  });

  test("saves a summary with one statement, which locks the claim", () => {
    const summary = {
      storyId: 101,
      content: commentSummary,
      model: "provider/model",
      commentCount: 7,
      storyCommentCount: 90,
      inputTokens: 1,
      outputTokens: 2,
      reasoningTokens: null,
      costUsd: "0.1",
    };
    const token = "5f0c6b1e-8a41-4a0e-9c5d-0d8f5a2f7b11";

    const { statements, result } = statementsOf(
      `saveSummary(${JSON.stringify(summary)}, "${token}")`,
      [["101"]],
    );

    expect(statements).toHaveLength(1);
    expect(statements[0]).toStartWith('insert into "summaries"');
    // PGlite has one connection, so no other test would miss the lock.
    expect(statements[0]).toMatch(/from "summary_claims" where .* for update/);
    expect(result).toBe(true);
  });
});

describe("getSummaryStore", () => {
  test.each([
    ["the database", "", "summaryStore"],
    ["the database", "production", "summaryStore"],
    ["the mock store", "development", "mockStore"],
  ])("is %s when ENVIRONMENT is '%s'", (_, environment, expected) => {
    const script = `
      const { getSummaryStore, summaryStore } =
        await import("./src/api/services/storage");
      const { mockStore } = await import("./src/api/services/storage/mockStore");
      const stores = { summaryStore, mockStore };
      console.log(
        Object.keys(stores).filter((name) => stores[name] === getSummaryStore()),
      );
    `;

    const result = runInNewProcess(script, { ENVIRONMENT: environment });

    expect(result.exitCode, result.stderr).toBe(0);
    expect(result.stdout).toContain(expected);
    expect(result.stdout.match(/Store/g)).toHaveLength(1);
  });
});
