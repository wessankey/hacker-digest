import { mockComments } from "@/mock/comments";
import { commentSummary } from "@/mock/summary";
import { describe, expect, test } from "bun:test";
import { commentSummarySchema } from "./schema";

const summary = {
  summary: ["One paragraph."],
  keyInsights: [{ text: "A point.", commentIds: [1] }],
  disagreements: [
    {
      question: "Which is better?",
      sides: [{ argument: "This one." }, { argument: "That one." }],
    },
  ],
};

const parses = (value: unknown) =>
  commentSummarySchema.safeParse(value).success;

describe("commentSummarySchema", () => {
  test("accepts a summary, with or without disagreements and insights", () => {
    expect(parses(summary)).toBe(true);
    expect(parses({ ...summary, disagreements: [] })).toBe(true);
    // Every insight can lose its references and be dropped.
    expect(parses({ ...summary, keyInsights: [] })).toBe(true);
  });

  test.each([
    ["has no paragraphs", { ...summary, summary: [] }],
    ["has no disagreements list", { ...summary, disagreements: undefined }],
    ["has insights without references", { ...summary, keyInsights: ["One"] }],
    [
      "has a disagreement with one side",
      {
        ...summary,
        disagreements: [{ question: "Why?", sides: [{ argument: "So." }] }],
      },
    ],
    [
      "is in the old format",
      {
        summary: ["One paragraph."],
        keyInsights: ["One"],
        sentiment: "neutral",
        justification: "Balanced.",
      },
    ],
  ])("rejects a summary that %s", (_, value) => {
    expect(parses(value)).toBe(false);
  });
});

describe("mock summary", () => {
  test("is in the summary format", () => {
    expect(commentSummarySchema.parse(commentSummary)).toEqual(commentSummary);
  });

  test("references only comments in the mock discussion", () => {
    const ids = new Set(mockComments.map(({ id }) => id));
    const references = commentSummary.keyInsights.flatMap(
      ({ commentIds }) => commentIds,
    );

    expect(references.length).toBeGreaterThan(0);
    for (const id of references) expect(ids).toContain(id);
  });
});
