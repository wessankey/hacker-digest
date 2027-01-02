import type { CommentSummary } from "@/api/services/summary/schema";

export type NumberedComment = {
  id: number;
  number: number;
  /** Missing when the model left it out. */
  paraphrase?: string;
};

/**
 * Gives every comment reference its number on the page, where they run on from
 * the key insights to the sides of the disagreements. A comment referenced twice
 * gets two numbers.
 */
export function numberComments({
  keyInsights,
  disagreements,
  commentParaphrases,
}: CommentSummary) {
  const paraphrases = new Map(
    commentParaphrases.map(({ commentId, paraphrase }) => [
      commentId,
      paraphrase.trim(),
    ]),
  );
  let count = 0;
  const numbered = (commentIds: number[]): NumberedComment[] =>
    commentIds.map((id) => ({
      id,
      number: ++count,
      paraphrase: paraphrases.get(id) || undefined,
    }));

  return {
    keyInsights: keyInsights.map(({ text, commentIds }) => ({
      text,
      comments: numbered(commentIds),
    })),
    disagreements: disagreements.map(({ question, sides }) => ({
      question,
      sides: sides.map(({ name, argument, commentIds }) => ({
        name,
        argument,
        comments: numbered(commentIds),
      })),
    })),
  };
}

export const formatCount = (count: number, noun: string) =>
  `${count.toLocaleString("en-US")} ${noun}${count === 1 ? "" : "s"}`;

/**
 * "498 of 525 comments". A summary can cover more comments than the story has
 * now, as some are deleted later, and then only the number covered makes sense.
 */
export function describeCoverage(covered: number, total: number) {
  if (covered > total) return formatCount(covered, "comment");
  return `${covered.toLocaleString("en-US")} of ${formatCount(total, "comment")}`;
}

// The sentiment tag must stay on the line of the title's end. A word longer than
// this may not fit next to the tag on the narrowest screens, so it has to be able
// to break.
const LONGEST_UNBROKEN_WORD = 11;
const LENGTH_KEPT_WITH_TAG = 3;

/** Splits a title so that `end` can be kept on one line with the sentiment tag. */
export function splitTitle(title: string) {
  const words = title.trim().split(/\s+/);
  const lastWord = Array.from(words.pop() ?? "");
  const before = words.map((word) => `${word} `).join("");
  if (lastWord.length <= LONGEST_UNBROKEN_WORD) {
    return { start: before, end: lastWord.join("") };
  }
  return {
    start: before + lastWord.slice(0, -LENGTH_KEPT_WITH_TAG).join(""),
    end: lastWord.slice(-LENGTH_KEPT_WITH_TAG).join(""),
  };
}
