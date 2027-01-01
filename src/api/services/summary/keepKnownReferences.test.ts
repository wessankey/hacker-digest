import { describe, expect, test } from "bun:test";
import { keepKnownReferences } from "./keepKnownReferences";

const withInsights = (
  ...keyInsights: { text: string; commentIds: number[] }[]
) => ({ summary: ["One."], keyInsights, disagreements: [] });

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
});
