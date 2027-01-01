import type { TCommentItem } from "../hackernews/types";

type ModelComment = Pick<TCommentItem, "id" | "parent" | "by" | "text">;

// Bounds the cost of a summary and the time it takes to write, well within what
// the model can read.
const MAX_DISCUSSION_TOKENS = 100_000;
// The estimate errs high for English prose, but can be too low for text such as
// Japanese or long hex strings.
const CHARS_PER_TOKEN = 3;

/**
 * How a comment or the title is written into the prompt, and so what its size is
 * counted on. "<" is escaped so that untrusted text can't close the tags around
 * it.
 */
export const toPromptJson = (value: unknown) =>
  JSON.stringify(value, null, 2).replace(/</g, "\\u003c");

/**
 * The comments to send to the model, in reading order and within `maxTokens`.
 *
 * The deepest replies are dropped first, and top-level comments only once every
 * reply is gone. At the same depth, the last in reading order goes first, so the
 * higher-ranked parts of the discussion survive. A reply is therefore never
 * kept without the comments above it.
 */
export function fitDiscussion(
  comments: TCommentItem[],
  maxTokens = MAX_DISCUSSION_TOKENS,
): ModelComment[] {
  const candidates = comments.map(({ id, parent, by, text, depth }) => ({
    depth,
    comment: { id, parent, by, text },
  }));

  const kept = new Set<ModelComment>();
  let chars = 0;
  // The sort is stable, so reading order holds within a depth.
  for (const { comment } of [...candidates].sort((a, b) => a.depth - b.depth)) {
    // The template follows each comment with a newline.
    chars += toPromptJson(comment).length + 1;
    if (chars > maxTokens * CHARS_PER_TOKEN) break;
    kept.add(comment);
  }

  return candidates
    .map(({ comment }) => comment)
    .filter((comment) => kept.has(comment));
}
