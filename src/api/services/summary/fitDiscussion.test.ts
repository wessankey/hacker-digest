import { afterEach, describe, expect, test } from "bun:test";
import { HackerNewsAPIProvider } from "../hackernews/apiProvider";
import discussion from "../hackernews/discussion.fixture.json";
import type { TCommentItem } from "../hackernews/types";
import { fitDiscussion } from "./fitDiscussion";

const realFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = realFetch;
});

const comment = (id: number, parent: number, depth: number): TCommentItem => ({
  id,
  parent,
  depth,
  by: "a",
  text: "x",
});

// Two top-level comments, 1 and 5, each with replies, in reading order.
const comments = [
  comment(1, 9, 0),
  comment(2, 1, 1),
  comment(3, 2, 2),
  comment(4, 1, 1),
  comment(5, 9, 0),
  comment(6, 5, 1),
  comment(7, 6, 2),
];

// Each of these is sent as 56 characters of JSON and a newline: 19 tokens.
const ROOM_FOR_ONE = 19;

describe("fitDiscussion", () => {
  test("sends each comment's ID, parent, author and text", () => {
    expect(fitDiscussion([comment(2, 1, 1)])).toEqual([
      { id: 2, parent: 1, by: "a", text: "x" },
    ]);
  });

  test.each([
    [7, [1, 2, 3, 4, 5, 6, 7]],
    // The deepest replies go first, the lowest-ranked of them before others.
    [6, [1, 2, 3, 4, 5, 6]],
    [5, [1, 2, 4, 5, 6]],
    [4, [1, 2, 4, 5]],
    [3, [1, 2, 5]],
    // Top-level comments go only once every reply has.
    [2, [1, 5]],
    [1, [1]],
    [0, []],
  ])("with room for %i comments keeps %j", (room, ids) => {
    const kept = fitDiscussion(comments, room * ROOM_FOR_ONE);

    expect(kept.map(({ id }) => id)).toEqual(ids);
  });

  test("counts the JSON around the text towards the limit", () => {
    expect(fitDiscussion([comment(1, 9, 0)], ROOM_FOR_ONE - 1)).toEqual([]);
  });

  test("counts the size of the text as it is sent, escapes included", () => {
    // "<" is sent as the six characters of \\u003c, so this takes 21 tokens.
    const escaped = { ...comment(1, 9, 0), text: "<" };

    expect(fitDiscussion([escaped], ROOM_FOR_ONE)).toEqual([]);
    expect(fitDiscussion([escaped], 21)).toHaveLength(1);
  });

  test("never keeps a reply deeper than one it dropped, on a sample discussion", async () => {
    globalThis.fetch = (async () =>
      Response.json(discussion)) as unknown as typeof fetch;
    const sample = await new HackerNewsAPIProvider().getComments({
      by: "alice",
      descendants: 13,
      id: 51130763,
      kids: [51132656, 51131033],
      score: 1,
      time: 1,
      title: "Sample",
      type: "story",
    });
    const sizes = new Set<number>();

    for (let limit = 0; limit <= 3000; limit += 25) {
      const ids = new Set(fitDiscussion(sample, limit).map(({ id }) => id));
      const kept = sample.filter(({ id }) => ids.has(id));
      const dropped = sample.filter(({ id }) => !ids.has(id));
      sizes.add(kept.length);

      expect(
        Math.max(-1, ...kept.map(({ depth }) => depth)),
      ).toBeLessThanOrEqual(
        Math.min(Infinity, ...dropped.map(({ depth }) => depth)),
      );
    }

    // The limits tried go from dropping everything to keeping everything.
    expect(sizes).toContain(0);
    expect(sizes).toContain(sample.length);
    expect(sizes.size).toBeGreaterThan(3);
  });
});
