import { describe, expect, test } from "bun:test";
import { getIneligibleReason } from "../summary/rules";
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

  test("gives only eligible stories", async () => {
    for (const { id } of await provider.getBestStories()) {
      const story = await provider.getStory(id);
      expect(getIneligibleReason(story!, Date.now())).toBeUndefined();
    }
  });

  test("returns nested replies in the same shape as the real provider", async () => {
    const [story] = await provider.getBestStories();
    const comments = await provider.getComments(story);
    const depths = new Map([[story.id, -1]]);

    for (const { id, parent, depth, text } of comments) {
      expect(depths.get(parent)).toBe(depth - 1);
      expect(text).not.toMatch(/<a |<p>|&#x/);
      depths.set(id, depth);
    }
    expect(Math.max(...depths.values())).toBeGreaterThanOrEqual(2);
  });
});
