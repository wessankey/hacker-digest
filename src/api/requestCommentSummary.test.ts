import {
  afterEach,
  beforeEach,
  describe,
  expect,
  mock,
  spyOn,
  test,
} from "bun:test";
import { maxDuration } from "@/app/page";
import {
  requestCommentSummary,
  WAIT_TIMEOUT_MS,
} from "./requestCommentSummary";
import type { Story, TCommentItem } from "./services/hackernews/types";
import {
  DISCUSSION_TIMEOUT_MS,
  ITEM_TIMEOUT_MS,
} from "./services/hackernews/apiProvider";
import { CLAIM_SECONDS, type SavedSummary } from "./services/storage";
import type { CommentSummary } from "./services/summary/schema";
import { GENERATION_TIMEOUT_MS } from "./services/summary/SummaryService";

const NOW = Date.parse("2026-06-30T12:00:00Z");

const story: Story = {
  by: "alice",
  descendants: 90,
  id: 101,
  kids: [201],
  score: 10,
  time: Date.parse("2026-06-29T12:00:00Z") / 1000,
  title: "Title from Hacker News",
  type: "story",
};
const oldStory = { ...story, time: Date.parse("2026-01-01") / 1000 };
const quietStory = { ...story, descendants: 49 };

const comments: TCommentItem[] = [
  {
    by: "bob",
    id: 201,
    parent: 101,
    depth: 0,
    text: "Comment from Hacker News",
  },
];

const newSummary: CommentSummary = {
  summary: ["First.", "Second."],
  sentiment: { label: "neutral", reason: "Balanced." },
  keyInsights: [{ text: "One", commentIds: [201] }],
  disagreements: [],
  commentParaphrases: [{ commentId: 201, paraphrase: "Says one." }],
};
const oldSummary = { ...newSummary, summary: ["Old."] };
/** 90 comments make this outdated, and 89 don't. */
const savedAt60: SavedSummary = { content: oldSummary, storyCommentCount: 60 };

const summaryResult = (summary: CommentSummary) => ({
  status: "summary" as const,
  summary,
});
const failed = { status: "failed" as const };

/** Fakes for one story, with time that passes only while sleeping. */
function createFakes({
  hnStory = story,
  saved,
  claimed = false,
}: { hnStory?: Story; saved?: SavedSummary; claimed?: boolean } = {}) {
  const state = {
    saved,
    token: claimed ? "another request's" : undefined,
    time: NOW,
    tasks: [] as (() => Promise<void>)[],
  };
  return {
    state,
    provider: {
      getStory: mock(async (id: number): Promise<Story | undefined> =>
        id === hnStory.id ? hnStory : undefined,
      ),
      getComments: mock(async () => comments),
    },
    store: {
      getSummary: mock(async () => state.saved),
      claimStory: mock(async () =>
        state.token ? undefined : (state.token = "mine"),
      ),
      isClaimed: mock(async () => !!state.token),
      releaseClaim: mock(async (_: number, token: string) => {
        if (state.token === token) state.token = undefined;
      }),
    },
    summaryService: {
      generateSummary: mock(
        async (from: Story): Promise<CommentSummary | undefined> => {
          state.saved = {
            content: newSummary,
            storyCommentCount: from.descendants,
          };
          return newSummary;
        },
      ),
    },
    runAfterResponse: mock((task: () => Promise<void>) => {
      state.tasks.push(task);
    }),
    now: () => state.time,
    sleep: mock(async (ms: number) => {
      state.time += ms;
    }),
  };
}

type Fakes = ReturnType<typeof createFakes>;

function expectNoSummaryGenerated(fakes: Fakes) {
  expect(fakes.runAfterResponse).not.toHaveBeenCalled();
  expect(fakes.provider.getComments).not.toHaveBeenCalled();
  expect(fakes.summaryService.generateSummary).not.toHaveBeenCalled();
}

let consoleError: ReturnType<typeof spyOn>;

beforeEach(() => {
  consoleError = spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  consoleError.mockRestore();
});

describe("requestCommentSummary", () => {
  test.each([
    ["missing", undefined],
    ["null", null],
    ["a string", "101"],
    ["zero", 0],
    ["negative", -101],
    ["a fraction", 101.5],
    ["NaN", NaN],
    ["infinite", Infinity],
    ["not a safe integer", Number.MAX_SAFE_INTEGER + 1],
    ["an array", [101]],
    ["an object that converts to a number", { valueOf: (): number => 101 }],
    ["a forged story", { ...story, title: "Forged", kids: [999] }],
  ])("rejects an ID that is %s", async (_, storyId) => {
    const fakes = createFakes();

    expect(await requestCommentSummary(storyId, fakes)).toEqual(failed);
    expect(fakes.store.getSummary).not.toHaveBeenCalled();
    expect(fakes.provider.getStory).not.toHaveBeenCalled();
    expectNoSummaryGenerated(fakes);
  });

  describe("without a saved summary", () => {
    test("summarizes the story and comments that the provider returns", async () => {
      const fakes = createFakes();

      expect(await requestCommentSummary(101, fakes)).toEqual(
        summaryResult(newSummary),
      );
      expect(fakes.provider.getStory).toHaveBeenCalledWith(101);
      expect(fakes.provider.getComments).toHaveBeenCalledWith(story);
      // generateSummary saves under the ID of the story it is given.
      expect(fakes.summaryService.generateSummary).toHaveBeenCalledWith(
        story,
        comments,
        "mine",
      );
      expect(fakes.state.token).toBeUndefined();
    });

    test.each([
      ["too old", oldStory, "too-old"],
      ["too quiet", quietStory, "too-few-comments"],
    ] as const)(
      "gives the reason when the story is %s",
      async (_, hnStory, reason) => {
        const fakes = createFakes({ hnStory });

        expect(await requestCommentSummary(101, fakes)).toEqual({
          status: "ineligible",
          reason,
        });
        expect(fakes.store.claimStory).not.toHaveBeenCalled();
        expectNoSummaryGenerated(fakes);
      },
    );

    test("fails for an ID the provider has no story for", async () => {
      const fakes = createFakes();

      expect(await requestCommentSummary(999, fakes)).toEqual(failed);
      expectNoSummaryGenerated(fakes);
    });

    test("fails and logs when Hacker News is unreachable", async () => {
      const fakes = createFakes();
      fakes.provider.getStory.mockRejectedValue(new Error("network down"));

      expect(await requestCommentSummary(101, fakes)).toEqual(failed);
      expect(consoleError).toHaveBeenCalledWith(
        "Error fetching the story:",
        "network down",
      );
      expectNoSummaryGenerated(fakes);
    });

    test.each<[string, (fakes: Fakes) => void]>([
      [
        "there are no comments left to summarize",
        ({ provider }) => provider.getComments.mockResolvedValue([]),
      ],
      [
        "the discussion can't be fetched",
        ({ provider }) =>
          provider.getComments.mockRejectedValue(new Error("network down")),
      ],
      [
        "the generation gives nothing",
        ({ summaryService }) =>
          summaryService.generateSummary.mockResolvedValue(undefined),
      ],
      [
        "the summary can't be saved",
        ({ summaryService }) =>
          summaryService.generateSummary.mockRejectedValue(
            new Error("no database"),
          ),
      ],
    ])("fails and releases its claim when %s", async (_, breakIt) => {
      const fakes = createFakes();
      breakIt(fakes);

      expect(await requestCommentSummary(101, fakes)).toEqual(failed);
      expect(fakes.state.token).toBeUndefined();
    });

    test("still returns the summary when its claim can't be released", async () => {
      const fakes = createFakes();
      fakes.store.releaseClaim.mockRejectedValue(new Error("no database"));

      expect(await requestCommentSummary(101, fakes)).toEqual(
        summaryResult(newSummary),
      );
    });

    test("uses a summary saved by another request just before its claim", async () => {
      const fakes = createFakes();
      fakes.store.getSummary.mockResolvedValueOnce(undefined);
      fakes.state.saved = { content: oldSummary, storyCommentCount: 90 };

      expect(await requestCommentSummary(101, fakes)).toEqual(
        summaryResult(oldSummary),
      );
      expect(fakes.state.token).toBeUndefined();
      expectNoSummaryGenerated(fakes);
    });
  });

  describe("while another request generates the summary", () => {
    /** Runs `event` during the given poll. */
    const during = (fakes: Fakes, poll: number, event: () => void) =>
      fakes.sleep.mockImplementation(async (ms) => {
        fakes.state.time += ms;
        if (fakes.sleep.mock.calls.length === poll) event();
      });

    test("waits for it", async () => {
      const fakes = createFakes({ claimed: true });
      during(fakes, 3, () => {
        fakes.state.saved = { content: newSummary, storyCommentCount: 90 };
        fakes.state.token = undefined;
      });

      expect(await requestCommentSummary(101, fakes)).toEqual(
        summaryResult(newSummary),
      );
      expect(fakes.sleep).toHaveBeenCalledTimes(3);
      expectNoSummaryGenerated(fakes);
    });

    test("sees it even if it is finished between the two looks of a poll", async () => {
      const fakes = createFakes({ claimed: true });
      fakes.store.isClaimed.mockImplementationOnce(async () => {
        fakes.state.saved = { content: newSummary, storyCommentCount: 90 };
        fakes.state.token = undefined;
        return true;
      });

      expect(await requestCommentSummary(101, fakes)).toEqual(
        summaryResult(newSummary),
      );
    });

    test("fails without generating when the other request fails", async () => {
      const fakes = createFakes({ claimed: true });
      during(fakes, 2, () => (fakes.state.token = undefined));

      expect(await requestCommentSummary(101, fakes)).toEqual(failed);
      expect(fakes.store.claimStory).toHaveBeenCalledTimes(1);
      expectNoSummaryGenerated(fakes);
    });

    test("gives up in time to answer", async () => {
      const fakes = createFakes({ claimed: true });

      expect(await requestCommentSummary(101, fakes)).toEqual(failed);
      const waited = fakes.state.time - NOW;
      expect(waited).toBeGreaterThanOrEqual(WAIT_TIMEOUT_MS);
      expect(ITEM_TIMEOUT_MS + waited).toBeLessThan(maxDuration * 1000);
      expectNoSummaryGenerated(fakes);
    });

    test.each(["isClaimed", "getSummary"] as const)(
      "keeps waiting when %s fails during a poll",
      async (method) => {
        const fakes = createFakes({ claimed: true });
        // The request's first look, which comes before it waits.
        fakes.store.getSummary.mockResolvedValueOnce(undefined);
        fakes.store[method].mockRejectedValueOnce(new Error("blip"));
        during(fakes, 2, () => {
          fakes.state.saved = { content: newSummary, storyCommentCount: 90 };
          fakes.state.token = undefined;
        });

        expect(await requestCommentSummary(101, fakes)).toEqual(
          summaryResult(newSummary),
        );
        expect(fakes.sleep).toHaveBeenCalledTimes(2);
        expect(consoleError).toHaveBeenCalledWith(
          "Error polling for the summary:",
          "blip",
        );
      },
    );

    test("gives up at the deadline, logging once, when every poll fails", async () => {
      const fakes = createFakes({ claimed: true });
      fakes.store.isClaimed.mockRejectedValue(new Error("no database"));

      expect(await requestCommentSummary(101, fakes)).toEqual(failed);
      const waited = fakes.state.time - NOW;
      expect(waited).toBeGreaterThanOrEqual(WAIT_TIMEOUT_MS);
      expect(ITEM_TIMEOUT_MS + waited).toBeLessThan(maxDuration * 1000);
      expect(consoleError).toHaveBeenCalledTimes(1);
    });
  });

  describe("with a saved summary", () => {
    test.each<[string, Story]>([
      ["current", { ...story, descendants: 89 }],
      ["outdated but the story too old", { ...oldStory, descendants: 500 }],
      ["saved and the story now has too few comments", quietStory],
    ])("returns it, without a refresh, when it is %s", async (_, hnStory) => {
      const fakes = createFakes({ hnStory, saved: savedAt60 });

      expect(await requestCommentSummary(101, fakes)).toEqual(
        summaryResult(oldSummary),
      );
      expect(fakes.store.claimStory).not.toHaveBeenCalled();
      expectNoSummaryGenerated(fakes);
    });

    test("doesn't refresh an outdated summary of a story under 50 comments", async () => {
      const fakes = createFakes({
        hnStory: quietStory,
        saved: { content: oldSummary, storyCommentCount: 20 },
      });

      expect(await requestCommentSummary(101, fakes)).toEqual(
        summaryResult(oldSummary),
      );
      expectNoSummaryGenerated(fakes);
    });

    test.each<[string, (fakes: Fakes) => void]>([
      [
        "Hacker News is unreachable",
        ({ provider }) =>
          provider.getStory.mockRejectedValue(new Error("network down")),
      ],
      [
        "the story is gone",
        ({ provider }) => provider.getStory.mockResolvedValue(undefined),
      ],
    ])("returns it when %s", async (_, breakIt) => {
      const fakes = createFakes({ saved: savedAt60 });
      breakIt(fakes);

      expect(await requestCommentSummary(101, fakes)).toEqual(
        summaryResult(oldSummary),
      );
      expectNoSummaryGenerated(fakes);
    });

    test("returns an outdated one at once and refreshes it afterwards", async () => {
      const fakes = createFakes({ saved: savedAt60 });

      expect(await requestCommentSummary(101, fakes)).toEqual(
        summaryResult(oldSummary),
      );
      expect(fakes.store.claimStory).not.toHaveBeenCalled();
      expect(fakes.state.tasks).toHaveLength(1);

      await fakes.state.tasks[0]();

      expect(fakes.state.token).toBeUndefined();
      expect(await requestCommentSummary(101, fakes)).toEqual(
        summaryResult(newSummary),
      );
      expect(fakes.summaryService.generateSummary).toHaveBeenCalledTimes(1);
    });

    test("refreshes once when opened twice before the refresh", async () => {
      const fakes = createFakes({ saved: savedAt60 });
      await requestCommentSummary(101, fakes);
      await requestCommentSummary(101, fakes);

      // The second finds the first's claim, or else its summary.
      await Promise.all(fakes.state.tasks.map((task) => task()));
      await fakes.state.tasks[1]();

      expect(fakes.summaryService.generateSummary).toHaveBeenCalledTimes(1);
    });

    test.each<[string, (fakes: Fakes) => void]>([
      [
        "the discussion can't be fetched",
        ({ provider }) =>
          provider.getComments.mockRejectedValue(new Error("network down")),
      ],
      [
        "the generation gives nothing",
        ({ summaryService }) =>
          summaryService.generateSummary.mockResolvedValue(undefined),
      ],
      [
        "the story can't be claimed",
        ({ store }) =>
          store.claimStory.mockRejectedValue(new Error("no database")),
      ],
    ])("keeps it when a refresh fails as %s", async (_, breakIt) => {
      const fakes = createFakes({ saved: savedAt60 });
      breakIt(fakes);
      await requestCommentSummary(101, fakes);

      // Must not reject: nothing handles it after the response.
      await fakes.state.tasks[0]();

      expect(fakes.state.token).toBeUndefined();
      expect(await requestCommentSummary(101, fakes)).toEqual(
        summaryResult(oldSummary),
      );
    });
  });

  test("fits a generation in the page's time limit, and waits longer", () => {
    const generation = DISCUSSION_TIMEOUT_MS + GENERATION_TIMEOUT_MS;

    expect(ITEM_TIMEOUT_MS + generation).toBeLessThan(maxDuration * 1000);
    expect(WAIT_TIMEOUT_MS).toBeGreaterThan(generation);
    expect(CLAIM_SECONDS).toBeGreaterThan(maxDuration);
  });
});
