import type { CommentSummary } from "@/api/services/summary/schema";
import { formatCount } from "@/utils/string";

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

/**
 * "498 of 525 comments". A summary can cover more comments than the story has
 * now, as some are deleted later, and then only the number covered makes sense.
 */
export function describeCoverage(covered: number, total: number) {
  if (covered > total) return formatCount(covered, "comment");
  return `${covered.toLocaleString("en-US")} of ${formatCount(total, "comment")}`;
}
