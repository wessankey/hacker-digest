import { describe, expect, test } from "bun:test";
import { keepKnownReferences } from "./keepKnownReferences";
import type { CommentSummary } from "./schema";

const sentiment = { label: "neutral", reason: "Balanced." } as const;

const withInsights = (
  ...keyInsights: { text: string; commentIds: number[] }[]
): CommentSummary => ({
  summary: ["One."],
  sentiment,
  keyInsights,
  disagreements: [],
  commentParaphrases: [],
});

/** A disagreement whose sides, named A, B and so on, have these references. */
const disagreement = (question: string, ...references: number[][]) => ({
  question,
  sides: references.map((commentIds, i) => ({
    name: "ABC"[i],
    argument: `Argument ${"ABC"[i]}.`,
    commentIds,
  })),
});

const withDisagreements = (
  ...disagreements: CommentSummary["disagreements"]
): CommentSummary => ({ ...withInsights(), disagreements });

const paraphrase = (commentId: number, text = `Says ${commentId}.`) => ({
  commentId,
  paraphrase: text,
});

const sent = [1, 2, 3];

describe("keepKnownReferences", () => {
  test("drops references to comments that weren't sent", () => {
    const summary = withInsights({ text: "A", commentIds: [2, 99, 1] });

    expect(keepKnownReferences(summary, sent)).toEqual(
      withInsights({ text: "A", commentIds: [2, 1] }),
    );
  });

  test("removes duplicate references", () => {
    const summary = withInsights({ text: "A", commentIds: [3, 3, 1, 3] });

    expect(keepKnownReferences(summary, sent)).toEqual(
      withInsights({ text: "A", commentIds: [3, 1] }),
    );
  });

  test("drops an insight with no reference left", () => {
    const summary = withInsights(
      { text: "Invented", commentIds: [99] },
      { text: "Unreferenced", commentIds: [] },
      { text: "Real", commentIds: [1] },
    );

    expect(keepKnownReferences(summary, sent)).toEqual(
      withInsights({ text: "Real", commentIds: [1] }),
    );
  });

  test("drops unknown and duplicate references from each side", () => {
    const summary = withDisagreements(
      disagreement("Why?", [2, 99, 1, 2], [3, 3]),
    );

    expect(keepKnownReferences(summary, sent)).toEqual(
      withDisagreements(disagreement("Why?", [2, 1], [3])),
    );
  });

  test("drops a side with no reference left, keeping the others", () => {
    const summary = withDisagreements(disagreement("Why?", [1], [2], [99]));

    expect(keepKnownReferences(summary, sent)).toEqual(
      withDisagreements(disagreement("Why?", [1], [2])),
    );
  });

  test("drops a disagreement with fewer than two sides left", () => {
    const summary = withDisagreements(
      disagreement("One side?", [1], [99]),
      disagreement("No sides?", [99], []),
      disagreement("Real?", [1], [2]),
    );

    expect(keepKnownReferences(summary, sent)).toEqual(
      withDisagreements(disagreement("Real?", [1], [2])),
    );
  });

  test("keeps paraphrases of comments referenced by an insight or a side", () => {
    const summary = {
      ...withInsights({ text: "A", commentIds: [1] }),
      disagreements: [disagreement("Why?", [2], [3])],
      commentParaphrases: [paraphrase(3), paraphrase(1), paraphrase(2)],
    };

    expect(keepKnownReferences(summary, sent)).toEqual(summary);
  });

  test("drops paraphrases of comments that weren't sent or aren't referenced", () => {
    const summary = {
      ...withInsights({ text: "A", commentIds: [1, 99] }),
      commentParaphrases: [paraphrase(99), paraphrase(1), paraphrase(2)],
    };

    expect(keepKnownReferences(summary, sent).commentParaphrases).toEqual([
      paraphrase(1),
    ]);
  });

  test("drops paraphrases of comments referenced only by what was dropped", () => {
    const summary = {
      ...withInsights({ text: "A", commentIds: [1] }),
      disagreements: [disagreement("One side?", [2], [99])],
      commentParaphrases: [paraphrase(1), paraphrase(2)],
    };

    expect(keepKnownReferences(summary, sent).commentParaphrases).toEqual([
      paraphrase(1),
    ]);
  });

  test("keeps only the first paraphrase of a comment", () => {
    const summary = {
      ...withInsights({ text: "A", commentIds: [1] }),
      commentParaphrases: [paraphrase(1, "First."), paraphrase(1, "Second.")],
    };

    expect(keepKnownReferences(summary, sent).commentParaphrases).toEqual([
      paraphrase(1, "First."),
    ]);
  });

  test("keeps a reference whose comment has no paraphrase", () => {
    const summary = {
      ...withInsights({ text: "A", commentIds: [1, 2] }),
      commentParaphrases: [paraphrase(2)],
    };

    expect(keepKnownReferences(summary, sent)).toEqual(summary);
  });
});
