import type { CommentSummary } from "./schema";

/**
 * The summary with each key insight and side referencing only comments in
 * `sentIds`, once each. An insight or side left with no reference can't be
 * traced to the discussion, so it is dropped, as is a disagreement left with
 * fewer than two sides.
 *
 * Only the first paraphrase of each comment still referenced is kept. A
 * referenced comment may have none.
 */
export function keepKnownReferences(
  summary: CommentSummary,
  sentIds: number[],
): CommentSummary {
  const sent = new Set(sentIds);
  const keepReferenced = <T extends { commentIds: number[] }>(items: T[]) =>
    items
      .map((item) => ({
        ...item,
        commentIds: [...new Set(item.commentIds)].filter((id) => sent.has(id)),
      }))
      .filter(({ commentIds }) => commentIds.length > 0);

  const keyInsights = keepReferenced(summary.keyInsights);
  const disagreements = summary.disagreements
    .map(({ question, sides }) => ({ question, sides: keepReferenced(sides) }))
    .filter(({ sides }) => sides.length >= 2);

  const unparaphrased = new Set(
    [...keyInsights, ...disagreements.flatMap(({ sides }) => sides)].flatMap(
      ({ commentIds }) => commentIds,
    ),
  );

  return {
    ...summary,
    keyInsights,
    disagreements,
    // Deleting each ID as it is paraphrased drops any repeat.
    commentParaphrases: summary.commentParaphrases.filter(({ commentId }) =>
      unparaphrased.delete(commentId),
    ),
  };
}
