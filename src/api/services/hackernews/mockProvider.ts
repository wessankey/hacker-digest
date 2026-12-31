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

  async getComments(story: Story): Promise<TCommentItem[]> {
    const comments = story.kids.reduce<TCommentItem[]>((acc, cur) => {
      const comment = mockComments[cur.toString()];
      if (comment) return [...acc, comment];
      return acc;
    }, []);

    // Only one mock story has fixture comments. The others borrow them.
    return comments.length > 0 ? comments : Object.values(mockComments);
  }
}
