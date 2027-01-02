import {
  afterEach,
  beforeEach,
  describe,
  expect,
  jest,
  mock,
  spyOn,
  test,
} from "bun:test";
import { listStories } from "./listStories";
import type { Story } from "./services/hackernews/types";
import type { TSummaryService } from "./services/summary/schema";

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
    const getSentiments = mock<TSummaryService["getSentiments"]>(
      async () =>
        new Map([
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
    expect(getSentiments).toHaveBeenCalledTimes(1);
    expect(getSentiments).toHaveBeenCalledWith([103, 101, 102]);
  });

  test("says when the stories were listed", async () => {
    const before = Date.now();
    const { listedAt } = await listStories({
      provider,
      summaryService: { getSentiments: async () => new Map() },
    });

    expect(listedAt).toBeGreaterThanOrEqual(before);
    expect(listedAt).toBeLessThanOrEqual(Date.now());
  });

  describe("when sentiments can't be read", () => {
    let consoleError: ReturnType<typeof spyOn>;

    beforeEach(() => {
      consoleError = spyOn(console, "error").mockImplementation(() => {});
    });

    afterEach(() => {
      consoleError.mockRestore();
      jest.useRealTimers();
    });

    test("still lists every story, and logs the error with its cause", async () => {
      // Drizzle's message is only the query. The reason is in the cause.
      const error = new Error("Failed query: select ...", {
        cause: new Error("database down"),
      });

      const { stories: listed } = await listStories({
        provider,
        summaryService: {
          getSentiments: async () => {
            throw error;
          },
        },
      });

      expect(listed).toEqual(stories);
      expect(consoleError).toHaveBeenCalledTimes(1);
      const [message, logged] = consoleError.mock.calls[0];
      expect(message).toBe("Error reading saved sentiments:");
      expect(logged).toBe(error);
    });

    test("stops waiting for a database that never answers", async () => {
      jest.useFakeTimers();
      const asked = Promise.withResolvers<void>();
      const listing = listStories({
        provider,
        summaryService: {
          getSentiments: () => {
            asked.resolve();
            return new Promise(() => {});
          },
        },
      });
      await asked.promise;

      jest.advanceTimersByTime(4_999);
      expect(consoleError).not.toHaveBeenCalled();
      jest.advanceTimersByTime(1);

      expect((await listing).stories).toEqual(stories);
      expect(consoleError).toHaveBeenCalledWith(
        "Error reading saved sentiments:",
        expect.objectContaining({ message: "Timed out after 5000 ms" }),
      );
    });
  });

  test("leaves no timer running once sentiments are read", async () => {
    jest.useFakeTimers();
    try {
      await listStories({
        provider,
        summaryService: { getSentiments: async () => new Map() },
      });

      expect(jest.getTimerCount()).toBe(0);
    } finally {
      jest.useRealTimers();
    }
  });
});
