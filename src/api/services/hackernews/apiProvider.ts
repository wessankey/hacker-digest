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
const ITEM_TIMEOUT_MS = 5000;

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

    // An empty home page would hide that every request failed.
    if (bestStories.length > 0 && bestStories.every((story) => !story)) {
      throw new Error("Could not load any story from Hacker News");
    }

    return bestStories.filter(
      (story): story is Story => !!story && story.kids.length > 0,
    );
  }

  private async fetchStory(id: number): Promise<Story> {
    return StorySchema.parse(await this.fetchItem(id));
  }

  private async fetchItem(id: number) {
    // The signal also aborts a body that stalls partway.
    const response = await fetch(`${this.baseUrl}/item/${id}.json`, {
      signal: AbortSignal.timeout(ITEM_TIMEOUT_MS),
    });
    if (!response.ok) {
      throw new Error(`Hacker News responded with ${response.status}`);
    }

    return response.json();
  }

  async getStory(id: number): Promise<Story | undefined> {
    // An unknown ID is a successful response with a `null` body.
    const item = await this.fetchItem(id);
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
