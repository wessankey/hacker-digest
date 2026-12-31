import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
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

describe("HackerNewsAPIProvider.getBestStories", () => {
  const provider = new HackerNewsAPIProvider();
  const story = (id: number) => ({ ...item, id });
  // JSON drops the key altogether.
  const withoutKids = { ...story(2), kids: undefined };

  // Answers the list request with `ids` and each item request from `items`.
  function stubBestStories(
    ids: number[],
    items: Record<number, () => Response> = {},
  ) {
    const urls: string[] = [];
    globalThis.fetch = (async (url: string) => {
      urls.push(url);
      if (url.endsWith("/beststories.json")) return Response.json(ids);
      const id = Number(url.match(/(\d+)\.json$/)![1]);
      return items[id]?.() ?? Response.json(story(id));
    }) as unknown as typeof fetch;
    return urls;
  }

  let consoleError: ReturnType<typeof spyOn<Console, "error">>;
  beforeEach(() => {
    consoleError = spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    consoleError.mockRestore();
  });

  const ids = async () => (await provider.getBestStories()).map((s) => s.id);

  test.each([
    ["omits `kids`", withoutKids],
    ["has an empty `kids`", { ...story(2), kids: [] }],
  ])("leaves out a story that %s without logging it", async (_, body) => {
    stubBestStories([1, 2, 3], { 2: () => Response.json(body) });

    expect(await ids()).toEqual([1, 3]);
    expect(consoleError).not.toHaveBeenCalled();
  });

  test.each<[string, () => Response]>([
    ["an invalid story", () => Response.json({ ...story(2), title: 5 })],
    ["a `null` item", () => Response.json(null)],
    ["a body that isn't JSON", () => new Response("<html>")],
    ["a non-OK status", () => Response.json(story(2), { status: 503 })],
    [
      "a rejected request",
      () => {
        throw new TypeError("network down");
      },
    ],
  ])("skips and logs %s, keeping the rest in order", async (_, respond) => {
    stubBestStories([3, 2, 1], { 2: respond });

    expect(await ids()).toEqual([3, 1]);
    expect(consoleError).toHaveBeenCalledTimes(1);
  });

  test("skips a request that stalls until the timeout aborts it", async () => {
    // Fire the timeout right away instead of after the real delay.
    const timeout = spyOn(AbortSignal, "timeout").mockImplementation(() => {
      const controller = new AbortController();
      setTimeout(() => controller.abort(new Error("timed out")), 10);
      return controller.signal;
    });
    stubBestStories([3, 2, 1]);
    const respond = globalThis.fetch;
    globalThis.fetch = ((url: string, init?: RequestInit) => {
      if (!url.endsWith("/item/2.json")) return respond(url, init);
      // Never settles unless the signal aborts.
      return new Promise((_, reject) => {
        const signal = init?.signal;
        signal?.addEventListener("abort", () => reject(signal.reason));
      });
    }) as typeof fetch;

    try {
      expect(await ids()).toEqual([3, 1]);
      expect(consoleError).toHaveBeenCalledTimes(1);
      expect(timeout).toHaveBeenCalledWith(5000);
    } finally {
      timeout.mockRestore();
    }
  }, 1000);

  test("throws when no story can be loaded", async () => {
    const down = () => new Response(null, { status: 503 });
    stubBestStories([1, 2], { 1: down, 2: down });

    await expect(provider.getBestStories()).rejects.toThrow("any story");
  });

  test("returns nothing when no loaded story has comments", async () => {
    const quiet = (id: number) => () =>
      Response.json({ ...story(id), kids: [] });
    stubBestStories([1, 2, 3], {
      1: quiet(1),
      2: () => Response.json(null),
      3: quiet(3),
    });

    expect(await ids()).toEqual([]);
  });

  test("returns nothing for an empty list", async () => {
    stubBestStories([]);

    expect(await ids()).toEqual([]);
  });

  test("considers only the first 16 IDs", async () => {
    const all = Array.from({ length: 20 }, (_, i) => i + 1);
    const urls = stubBestStories(all, { 1: () => Response.json(null) });

    expect(await ids()).toEqual(all.slice(1, 16));
    expect(urls).toHaveLength(17);
  });

  test("throws when the list request fails", async () => {
    stubFetch({ error: "unavailable" }, 503);

    await expect(provider.getBestStories()).rejects.toThrow();
  });
});
