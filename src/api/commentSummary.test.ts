import { describe, expect, test } from "bun:test";
import path from "node:path";
import { commentSummary } from "../mock/summary";
import { bestStoriesMock } from "../mock/bestStories";

describe("mock mode", () => {
  test("opens a summary with no database or Firebase variables set", () => {
    const env = Object.fromEntries(
      Object.entries(process.env).filter(
        ([name]) => !/^(DATABASE_|FIREBASE_)/.test(name),
      ),
    );
    const script = `
      const { fetchCommentSummary } = await import("./src/api/commentSummary");
      const summary = await fetchCommentSummary(${bestStoriesMock[0].id});
      console.log(JSON.stringify(summary));
    `;

    // A new process, so that every module is imported afresh without the
    // variables, and no .env file can put them back.
    const result = Bun.spawnSync(
      [process.execPath, "--no-env-file", "-e", script],
      {
        cwd: path.join(import.meta.dir, "../.."),
        env: { ...env, ENVIRONMENT: "development" },
      },
    );

    expect(result.exitCode, result.stderr.toString()).toBe(0);
    expect(JSON.parse(result.stdout.toString())).toEqual(commentSummary);
  });
});
