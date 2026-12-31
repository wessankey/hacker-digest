import { bestStoriesMock } from "@/mock/bestStories";
import { mockComments } from "@/mock/comments";
import { TCommentItem, HackerNewsProvider, Story } from "./types";

export class HackerNewsMockProvider implements HackerNewsProvider {
  async getBestStories(): Promise<Story[]> {
    return bestStoriesMock;
  }

  async getStory(id: number): Promise<Story | undefined> {
    return bestStoriesMock.find(
      (story) =>
        story.id === id && story.type === "story" && story.kids.length > 0,
    );
  }

  // There is one fixture discussion, which every mock story borrows.
  async getComments(story: Story): Promise<TCommentItem[]> {
    return mockComments.map((comment) =>
      comment.depth === 0 ? { ...comment, parent: story.id } : comment,
    );
  }
}
