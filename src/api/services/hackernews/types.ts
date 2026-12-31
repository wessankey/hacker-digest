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

const AlgoliaCommentSchema = z.object({
  id: z.number(),
  author: z.string().nullish(),
  text: z.string().nullish(),
  get children() {
    return z.array(AlgoliaCommentSchema);
  },
});

export type AlgoliaComment = z.infer<typeof AlgoliaCommentSchema>;

/** Algolia's item response: the story, with its discussion as a tree. */
export const AlgoliaItemSchema = z.object({
  children: z.array(AlgoliaCommentSchema),
});

export type TCommentItem = {
  id: number;
  by: string;
  /** Plain text, without HTML markup. */
  text: string;
  /** The story for a top-level comment, otherwise the comment replied to. */
  parent: number;
  /** 0 for a top-level comment, 1 for a reply to one, and so on. */
  depth: number;
};

export interface HackerNewsProvider {
  /** Leaves out stories that fail to load or have no comments, and rejects if none could be loaded. */
  getBestStories: () => Promise<Story[]>;
  /** Resolves to nothing unless the ID is a story that isn't dead or deleted and has comments. */
  getStory: (id: number) => Promise<Story | undefined>;
  /**
   * The story's discussion in reading order: each comment is followed by its
   * replies, and top-level comments are in Hacker News's ranking.
   */
  getComments: (story: Story) => Promise<TCommentItem[]>;
}
