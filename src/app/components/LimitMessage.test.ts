import { DAILY_SUMMARIES_PER_VISITOR } from "@/api/services/limits/SummaryLimits";
import { describe, expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { LimitMessage } from "./LimitMessage";

describe("LimitMessage", () => {
  test.each([
    ["daily-cap", "spending limit for now", "after midnight UTC at the latest"],
    [
      "visitor-limit",
      `your limit of ${DAILY_SUMMARIES_PER_VISITOR} new summaries`,
      "after midnight UTC",
    ],
    ["monthly-budget", "AI budget for this month", "next month"],
  ] as const)(
    "says for %s what was reached and when it ends",
    (reason, limit, end) => {
      const html = renderToStaticMarkup(
        createElement(LimitMessage, { reason, onClose: () => {} }),
      );

      expect(html).toContain(limit);
      expect(html).toContain(end);
      expect(html).toContain("already have a saved summary still open");
      expect(html).not.toContain("Try Again");
    },
  );
});
