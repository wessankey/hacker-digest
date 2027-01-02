import { runInNewProcess } from "@/test/runInNewProcess";
import { expect, test } from "bun:test";
import { createVisitorId } from "./visitorId";

// Runs in a new process, so that the stubs can't reach other tests.
test("summaryLimits identifies visitors by Vercel's header and the secret", () => {
  // Stands in for the request and for Neon's endpoint, so nothing is sent.
  const script = `
    Bun.plugin({
      name: "request-headers",
      setup: (build) =>
        build.module("next/headers", () => ({
          loader: "object",
          exports: {
            headers: async () =>
              new Headers({ "x-vercel-forwarded-for": "203.0.113.7" }),
          },
        })),
    });
    const { neonConfig } = await import("@neondatabase/serverless");
    const queries = [];
    neonConfig.fetchFunction = async (_, init) => {
      queries.push(JSON.parse(init.body));
      return Response.json({
        command: "INSERT",
        rowCount: 1,
        fields: [{ name: "day", dataTypeID: 1082 }],
        rows: [["2026-03-10"]],
      });
    };
    const { summaryLimits } = await import("./src/api/services/limits");
    const admission = await summaryLimits.admit();
    console.log(JSON.stringify({ admitted: "reservation" in admission, queries }));
  `;

  const result = runInNewProcess(script, {
    DATABASE_URL: "postgresql://user:password@pooled.example.test/app",
    VISITOR_ID_SECRET: "the secret",
  });

  expect(result.exitCode, result.stderr).toBe(0);
  const { admitted, queries } = JSON.parse(result.stdout);
  expect(admitted).toBe(true);
  const [day, visitorId] = queries[0].params;
  expect(queries[0].query).toContain("daily_visitor_summaries");
  expect(visitorId).toBe(createVisitorId("203.0.113.7", day, "the secret"));
});
