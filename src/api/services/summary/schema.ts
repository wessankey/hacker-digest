import { TCommentItem, Story } from "@/api/services/hackernews/types";
import { z } from "zod";

// Both the shape asked of the model and the shape a stored summary must have to
// be read back. A stored summary that doesn't match is replaced with a new one.
export const commentSummarySchema = z.object({
  summary: z
    .array(z.string())
    .min(1)
    .describe("A short account of the discussion, one paragraph per item."),
  sentiment: z
    .object({
      label: z.enum(["positive", "neutral", "negative"]),
      reason: z.string().describe("One short sentence on why."),
    })
    .describe("The overall tone of the whole discussion."),
  keyInsights: z
    .array(
      z.object({
        text: z.string().describe("A notable point made in the discussion."),
        commentIds: z
          .array(z.number())
          .describe("The id of each comment that made this point."),
      }),
    )
    .describe("The key insights of the discussion."),
  disagreements: z
    .array(
      z.object({
        question: z
          .string()
          .describe("The question on which commenters hold competing views."),
        sides: z
          .array(
            z.object({
              name: z
                .string()
                .describe("A name for this side, in a few words."),
              argument: z.string().describe("What this side argues."),
              commentIds: z
                .array(z.number())
                .describe("The id of each comment that argues this side."),
            }),
          )
          .min(2),
      }),
    )
    .describe("Empty if commenters don't disagree."),
  // One list for the whole summary, so that a comment referenced more than once
  // is paraphrased once. It comes last, when the model has chosen its references.
  commentParaphrases: z
    .array(
      z.object({
        commentId: z.number().describe("The id of a referenced comment."),
        paraphrase: z.string().describe("What the comment says, in one line."),
      }),
    )
    .describe(
      "One for each comment referenced by a key insight or a side, and no others.",
    ),
});

export type CommentSummary = z.infer<typeof commentSummarySchema>;

export type SentimentLabel = CommentSummary["sentiment"]["label"];

/** A summary with when and how it was written. */
export type SummaryRecord = {
  content: CommentSummary;
  model: string;
  createdAt: Date;
  /** The number of comments sent to the model. */
  commentCount: number;
};

export type TSummaryService = {
  getSummary: (
    story: Story,
    comments: TCommentItem[],
  ) => Promise<SummaryRecord | undefined>;
  getCachedSummary: (storyId: number) => Promise<SummaryRecord | undefined>;
  /** Only reads saved summaries. Leaves out a story that has none. */
  getSentiments: (storyIds: number[]) => Promise<Map<number, SentimentLabel>>;
};
