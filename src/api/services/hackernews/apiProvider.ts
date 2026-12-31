import { decode } from "html-entities";
import { z } from "zod";
import {
  BestStoriesSchema,
  CommentItemSchema,
  HackerNewsProvider,
  Story,
  StorySchema,
  TCommentItem,
} from "./types";

const MAX_COMMENTS = 100;

export class HackerNewsAPIProvider implements HackerNewsProvider {
  private readonly baseUrl = "https://hacker-news.firebaseio.com/v0/";

  async getBestStories(): Promise<Story[]> {
    const response = await fetch(`${this.baseUrl}/beststories.json`);
    const data = await response.json();
    const bestStoryIds = BestStoriesSchema.parse(data);

    const bestStories = await Promise.all(
      bestStoryIds.slice(0, 16).map((id) =>
        this.fetchStory(id).catch((error) => {
          console.error(`Error fetching story ${id}:`, error);
          return undefined;
        }),
      ),
    );

    return bestStories.filter(
      (story): story is Story => !!story && story.kids.length > 0,
    );
  }

  private async fetchStory(id: number): Promise<Story> {
    const response = await fetch(`${this.baseUrl}/item/${id}.json`);
    if (!response.ok) {
      throw new Error(`Hacker News responded with ${response.status}`);
    }

    return StorySchema.parse(await response.json());
  }

  async getStory(id: number): Promise<Story | undefined> {
    const response = await fetch(`${this.baseUrl}/item/${id}.json`);
    if (!response.ok) {
      throw new Error(`Hacker News responded with ${response.status}`);
    }

    // An unknown ID is a successful response with a `null` body.
    const item = await response.json();
    if (item?.type !== "story" || item.dead || item.deleted) return undefined;

    const story = StorySchema.safeParse(item);
    if (!story.success || story.data.kids.length === 0) return undefined;

    return story.data;
  }

  async getComments(story: Story): Promise<TCommentItem[]> {
    const commentDetailRequests = story.kids.map((childId) =>
      fetch(`${this.baseUrl}/item/${childId}.json`),
    );

    const commentDetailsJson = await Promise.all(
      (await Promise.all(commentDetailRequests)).map((detail) => detail.json()),
    );

    const commentDetailsParsed = z
      .array(CommentItemSchema)
      .parse(commentDetailsJson)
      .filter(
        (comment) =>
          !comment.dead && !comment.deleted && comment.type === "comment",
      )
      .slice(0, MAX_COMMENTS)
      .map((comment) => ({
        id: comment.id,
        text: decode(comment.text),
        by: comment.by,
        parent: comment.parent,
      }));

    return commentDetailsParsed;
  }
}
