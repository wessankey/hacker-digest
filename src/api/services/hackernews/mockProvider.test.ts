import { describe, expect, test } from "bun:test";
import { HackerNewsMockProvider } from "./mockProvider";

describe("HackerNewsMockProvider", () => {
  const provider = new HackerNewsMockProvider();

  test("finds every mock story and gives it comments", async () => {
    const stories = await provider.getBestStories();
    expect(stories.length).toBeGreaterThan(0);

    for (const { id } of stories) {
      const story = await provider.getStory(id);
      expect(story?.id).toBe(id);
      expect(await provider.getComments(story!)).not.toBeEmpty();
    }
  });
});
