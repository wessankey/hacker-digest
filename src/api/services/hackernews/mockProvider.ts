import { bestStoriesMock } from "@/mock/bestStories";
import { mockComments } from "@/mock/comments";
import { TCommentItem, HackerNewsProvider, Story } from "./types";

const HOUR_S = 60 * 60;
const newestTime = Math.max(...bestStoriesMock.map(({ time }) => time));

/** The fixtures, moved in time so that the newest was posted an hour ago. */
function recentStories(): Story[] {
  const shift = Math.floor(Date.now() / 1000) - HOUR_S - newestTime;
  return bestStoriesMock.map((story) => ({
    ...story,
    time: story.time + shift,
  }));
}

export class HackerNewsMockProvider implements HackerNewsProvider {
  async getBestStories(): Promise<Story[]> {
    return recentStories();
  }

  async getStory(id: number): Promise<Story | undefined> {
    return recentStories().find(
      (story) => story.id === id && story.type === "story",
    );
  }

  // There is one fixture discussion, which every mock story borrows.
  async getComments(story: Story): Promise<TCommentItem[]> {
    return mockComments.map((comment) =>
      comment.depth === 0 ? { ...comment, parent: story.id } : comment,
    );
  }
}
