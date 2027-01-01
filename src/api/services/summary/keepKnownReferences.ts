import type { CommentSummary } from "./schema";

/**
 * The summary with each key insight referencing only comments in `sentIds`,
 * once each. An insight left with no reference can't be traced to the
 * discussion, so it is dropped.
 */
export function keepKnownReferences(
  summary: CommentSummary,
  sentIds: number[],
): CommentSummary {
  const sent = new Set(sentIds);

  return {
    ...summary,
    keyInsights: summary.keyInsights
      .map(({ text, commentIds }) => ({
        text,
        commentIds: [...new Set(commentIds)].filter((id) => sent.has(id)),
      }))
      .filter(({ commentIds }) => commentIds.length > 0),
  };
}
