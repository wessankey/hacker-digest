import { z } from "zod";

export const StorySchema = z.object({
  by: z.string(),
  descendants: z.number(),
  id: z.number(),
  // Hacker News omits `kids` when there are no comments.
  kids: z.array(z.number()).default([]),
  score: z.number(),
  time: z.number(),
  title: z.string(),
  type: z.string(), // TODO: enum
  url: z.string().optional(),
});

export const BestStoriesSchema = z.array(z.number());

export type Story = z.infer<typeof StorySchema>;

export const CommentItemSchema = z.object({
  by: z.string().optional(),
  id: z.number(),
  kids: z.array(z.number()).optional(),
  parent: z.number(),
  text: z.string().optional(),
  time: z.number(),
  type: z.string(),
  deleted: z.boolean().optional(),
  dead: z.boolean().optional(),
});

export type TCommentItemSchema = z.infer<typeof CommentItemSchema>;

export type TCommentItem = Pick<
  TCommentItemSchema,
  "id" | "by" | "text" | "parent"
> & {
  nestedComments?: Omit<TCommentItem, "nestedComments">[];
};

export interface HackerNewsProvider {
  /** Leaves out stories that fail to load or have no comments, and rejects if none could be loaded. */
  getBestStories: () => Promise<Story[]>;
  /** Resolves to nothing unless the ID is a story that isn't dead or deleted and has comments. */
  getStory: (id: number) => Promise<Story | undefined>;
  getComments: (story: Story) => Promise<TCommentItem[]>;
}
