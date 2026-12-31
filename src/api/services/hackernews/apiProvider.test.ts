import { afterEach, describe, expect, test } from "bun:test";
import { HackerNewsAPIProvider } from "./apiProvider";
import discussion from "./discussion.fixture.json";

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
    ["a deleted story", { ...item, deleted: true }],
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

describe("HackerNewsAPIProvider.getComments", () => {
  const provider = new HackerNewsAPIProvider();
  const story = { ...item, id: 51130763, kids: [51132656, 51131033] };

  async function getComments() {
    stubFetch(discussion);
    return provider.getComments(story);
  }

  test("fetches the whole discussion from Algolia in one request", async () => {
    const urls = stubFetch(discussion);
    await provider.getComments(story);

    expect(urls).toEqual(["https://hn.algolia.com/api/v1/items/51130763"]);
  });

  test("returns replies at every depth, in reading order, with their parents", async () => {
    const structure = (await getComments()).map(({ depth, id, parent }) => [
      depth,
      id,
      parent,
    ]);

    // Top-level comments follow the story's `kids`, not Algolia's order.
    expect(structure).toEqual([
      [0, 51132656, 51130763],
      [1, 51132960, 51132656],
      [2, 51134423, 51132960],
      [3, 51137163, 51134423],
      [4, 51137309, 51137163],
      [5, 51138780, 51137309],
      // 900000001 is deleted, but the reply under it stays where it was.
      [3, 900000002, 900000001],
      [1, 51136027, 51132656],
      [2, 51137296, 51136027],
      [3, 51137485, 51137296],
      [4, 51138168, 51137485],
      [0, 51131033, 51130763],
      [1, 51131329, 51131033],
      // 900000005 is flagged, so only the reply under it is left.
      [3, 900000006, 900000005],
    ]);
  });

  test("puts top-level comments that aren't in `kids` last", async () => {
    stubFetch(discussion);
    const comments = await provider.getComments({
      ...story,
      kids: [51132656],
    });
    const unlisted = await provider.getComments({ ...story, kids: [] });

    const topLevel = (list: typeof comments) =>
      list.filter(({ depth }) => depth === 0).map(({ id }) => id);
    expect(topLevel(comments)).toEqual([51132656, 51131033]);
    expect(topLevel(unlisted)).toEqual([51131033, 51132656]);
  });

  test("skips deleted comments and comments without an author or text", async () => {
    const ids = (await getComments()).map(({ id }) => id);

    expect(ids).not.toContain(900000001);
    expect(ids).not.toContain(900000003);
    expect(ids).not.toContain(900000004);
  });

  test("skips a comment a moderator removed, but not one mentioning it", async () => {
    const ids = (await getComments()).map(({ id }) => id);

    expect(ids).not.toContain(900000005);
    expect(ids).toContain(900000006);
  });

  test("returns each comment's author and its text without markup", async () => {
    const comments = await getComments();
    const byId = (id: number) => comments.find((comment) => comment.id === id);

    expect(byId(51131329)).toEqual({
      id: 51131329,
      by: "PetahNZ",
      text: "The year of the AI. For better or worse.",
      parent: 51131033,
      depth: 1,
    });
    expect(byId(51137485)?.text).toContain(
      "https://www.tdpri.com/threads/feeling-the-itch.1210223/?post_id=13871721#post-13871721",
    );
    expect(byId(51137163)?.text).toContain(
      "\n\n    snare808  .... X... .... X...",
    );
    for (const { text } of comments) {
      expect(text).not.toMatch(/<\/?(p|a|i|pre|code)\b|&#x|&quot;/);
    }
  });

  test("throws when the request to Algolia fails", async () => {
    stubFetch({ message: "Not Found" }, 404);

    await expect(provider.getComments(story)).rejects.toThrow("404");
  });
});
