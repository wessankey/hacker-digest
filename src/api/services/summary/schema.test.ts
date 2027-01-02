import { mockComments } from "@/mock/comments";
import { commentSummary } from "@/mock/summary";
import { describe, expect, test } from "bun:test";
import { commentSummarySchema } from "./schema";

const side = { name: "This", argument: "This one.", commentIds: [1] };
const otherSide = { name: "That", argument: "That one.", commentIds: [2] };

const summary = {
  summary: ["One paragraph."],
  sentiment: { label: "positive", reason: "Most are pleased." },
  keyInsights: [{ text: "A point.", commentIds: [1] }],
  disagreements: [{ question: "Which is better?", sides: [side, otherSide] }],
  commentParaphrases: [
    { commentId: 1, paraphrase: "Prefers this one." },
    { commentId: 2, paraphrase: "Prefers that one." },
  ],
};

const withSide = (changed: object) => ({
  ...summary,
  disagreements: [{ question: "Why?", sides: [changed, otherSide] }],
});

const parses = (value: unknown) =>
  commentSummarySchema.safeParse(value).success;

describe("commentSummarySchema", () => {
  test("accepts a summary, with or without disagreements and insights", () => {
    expect(parses(summary)).toBe(true);
    expect(parses({ ...summary, disagreements: [] })).toBe(true);
    // Every insight can lose its references and be dropped.
    expect(parses({ ...summary, keyInsights: [] })).toBe(true);
    // The model can leave paraphrases out.
    expect(parses({ ...summary, commentParaphrases: [] })).toBe(true);
  });

  test.each(["positive", "neutral", "negative"])(
    "accepts a %s sentiment",
    (label) => {
      const sentiment = { label, reason: "Because." };

      expect(parses({ ...summary, sentiment })).toBe(true);
    },
  );

  test.each([
    ["has no paragraphs", { ...summary, summary: [] }],
    ["has no disagreements list", { ...summary, disagreements: undefined }],
    ["has insights without references", { ...summary, keyInsights: ["One"] }],
    [
      "has a disagreement with one side",
      { ...summary, disagreements: [{ question: "Why?", sides: [side] }] },
    ],
    ["has no sentiment", { ...summary, sentiment: undefined }],
    [
      "has a sentiment without a reason",
      { ...summary, sentiment: { label: "positive" } },
    ],
    [
      "has an unknown sentiment",
      { ...summary, sentiment: { label: "mixed", reason: "Because." } },
    ],
    ["has no paraphrases list", { ...summary, commentParaphrases: undefined }],
    ["has a side without a name", withSide({ ...side, name: undefined })],
    [
      "has a side without references",
      withSide({ ...side, commentIds: undefined }),
    ],
    [
      "is in the WES-40 format",
      {
        summary: ["One paragraph."],
        keyInsights: [{ text: "A point.", commentIds: [1] }],
        disagreements: [
          {
            question: "Which is better?",
            sides: [{ argument: "This one." }, { argument: "That one." }],
          },
        ],
      },
    ],
    [
      "is in the first format",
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

  const references = [
    ...commentSummary.keyInsights,
    ...commentSummary.disagreements.flatMap(({ sides }) => sides),
  ].flatMap(({ commentIds }) => commentIds);

  test("references only comments in the mock discussion", () => {
    const ids = new Set(mockComments.map(({ id }) => id));

    expect(references.length).toBeGreaterThan(0);
    for (const id of references) expect(ids).toContain(id);
  });

  test("paraphrases each referenced comment once, and no others", () => {
    const paraphrased = commentSummary.commentParaphrases.map(
      ({ commentId }) => commentId,
    );

    expect(paraphrased.toSorted()).toEqual([...new Set(references)].toSorted());
  });
});
