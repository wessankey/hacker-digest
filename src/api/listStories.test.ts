import { describe, expect, mock, spyOn, test } from "bun:test";
import { listStories } from "./listStories";
import type { Story } from "./services/hackernews/types";
import type { SentimentLabel } from "./services/summary/schema";

const story = (id: number): Story => ({
  by: "alice",
  descendants: 1,
  id,
  kids: [id + 1000],
  score: 10,
  time: 1700000000,
  title: `Story ${id}`,
  type: "story",
});

const stories = [story(103), story(101), story(102)];
const provider = { getBestStories: async () => stories };

describe("listStories", () => {
  test("gives each story its saved sentiment, in Hacker News order", async () => {
    const getSentiments = mock(
      async () =>
        new Map<number, SentimentLabel>([
          [101, "negative"],
          [103, "positive"],
        ]),
    );

    const { stories: listed } = await listStories({
      provider,
      summaryService: { getSentiments },
    });

    expect(listed.map(({ id, sentiment }) => [id, sentiment])).toEqual([
      [103, "positive"],
      [101, "negative"],
      [102, undefined],
    ]);
    expect(getSentiments.mock.calls).toEqual([[[103, 101, 102]]] as never);
  });

  test("still lists every story, and logs, when sentiments can't be read", async () => {
    const consoleError = spyOn(console, "error").mockImplementation(() => {});
    try {
      const { stories: listed } = await listStories({
        provider,
        summaryService: {
          getSentiments: async () => {
            throw new Error("database down");
          },
        },
      });

      expect(listed).toEqual(stories);
      expect(consoleError).toHaveBeenCalledWith(
        "Error reading saved sentiments:",
        "database down",
      );
    } finally {
      consoleError.mockRestore();
    }
  });
});
