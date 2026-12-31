import { afterEach, describe, expect, test } from "bun:test";
import { HackerNewsAPIProvider } from "./apiProvider";

const realFetch = globalThis.fetch;

const item = {
  by: "alice",
  descendants: 2,
  id: 101,
  kids: [201, 202],
  score: 10,
  time: 1700000000,
  title: "A real story",
  type: "story",
  url: "https://example.com/",
};

function stubFetch(body: unknown, status = 200) {
  const urls: string[] = [];
  globalThis.fetch = (async (url: string) => {
    urls.push(url);
    return new Response(JSON.stringify(body), { status });
  }) as unknown as typeof fetch;
  return urls;
}

afterEach(() => {
  globalThis.fetch = realFetch;
});

describe("HackerNewsAPIProvider.getStory", () => {
  const provider = new HackerNewsAPIProvider();

  test("returns the story Hacker News has under the ID", async () => {
    const urls = stubFetch(item);

    expect(await provider.getStory(101)).toEqual(item);
    expect(urls).toHaveLength(1);
    expect(urls[0]).toEndWith("/item/101.json");
  });

  const { kids, ...withoutKids } = item;

  test.each([
    ["an unknown ID", null],
    ["a comment", { id: 101, type: "comment", parent: 1, time: 1, kids }],
    ["a job", { ...item, type: "job", descendants: undefined }],
    ["a poll", { ...item, type: "poll" }],
    ["a dead story", { ...item, dead: true }],
    ["a deleted story", { id: 101, type: "story", time: 1, deleted: true }],
    ["a story without comments", { ...withoutKids, descendants: 0 }],
    ["a story with an empty comment list", { ...item, kids: [] }],
  ])("returns nothing for %s", async (_, body) => {
    stubFetch(body);

    expect(await provider.getStory(101)).toBeUndefined();
  });

  test("throws when the request to Hacker News fails", async () => {
    stubFetch({ error: "unavailable" }, 503);

    await expect(provider.getStory(101)).rejects.toThrow("503");
  });
});
