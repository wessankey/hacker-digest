import { TCommentItem, Story } from "@/api/services/hackernews/types";
import { z } from "zod";

// Both the shape asked of the model and the shape a stored summary must have to
// be read back. A stored summary that doesn't match is replaced with a new one.
export const commentSummarySchema = z.object({
  summary: z
    .array(z.string())
    .min(1)
    .describe("A short account of the discussion, one paragraph per item."),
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
              argument: z.string().describe("What this side argues."),
            }),
          )
          .min(2),
      }),
    )
    .describe("Empty if commenters don't disagree."),
});

export type CommentSummary = z.infer<typeof commentSummarySchema>;

export type TSummaryService = {
  getSummary: (
    story: Story,
    comments: TCommentItem[],
  ) => Promise<CommentSummary | undefined>;
  getCachedSummary: (storyId: number) => Promise<CommentSummary | undefined>;
};
