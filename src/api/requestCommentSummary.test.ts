import {
  afterEach,
  beforeEach,
  describe,
  expect,
  mock,
  spyOn,
  test,
} from "bun:test";
import { requestCommentSummary } from "./requestCommentSummary";
import type { Story, TCommentItem } from "./services/hackernews/types";
import type { CommentSummary, SummaryResult } from "./services/summary/schema";

const story: Story = {
  by: "alice",
  descendants: 1,
  id: 101,
  kids: [201],
  score: 10,
  time: 1700000000,
  title: "Title from Hacker News",
  type: "story",
};

const comments: TCommentItem[] = [
  {
    by: "bob",
    id: 201,
    parent: 101,
    depth: 0,
    text: "Comment from Hacker News",
  },
];

const summary: CommentSummary = {
  summary: ["First.", "Second."],
  sentiment: { label: "neutral", reason: "Balanced." },
  keyInsights: [{ text: "One", commentIds: [201] }],
  disagreements: [],
  commentParaphrases: [{ commentId: 201, paraphrase: "Says one." }],
};

const found: SummaryResult = { status: "summary", summary };
const failure: SummaryResult = { status: "unavailable", reason: "failure" };

function createFakes({ cached }: { cached?: CommentSummary } = {}) {
  return {
    provider: {
      getStory: mock(async (id: number) =>
        id === story.id ? story : undefined,
      ),
      getComments: mock(async () => comments),
    },
    summaryService: {
      getCachedSummary: mock(async () => cached),
      getSummary: mock(async (): Promise<SummaryResult> => found),
    },
  };
}

function expectNoSummaryGenerated(fakes: ReturnType<typeof createFakes>) {
  expect(fakes.summaryService.getSummary).not.toHaveBeenCalled();
}

let consoleError: ReturnType<typeof spyOn>;

beforeEach(() => {
  consoleError = spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  consoleError.mockRestore();
});

describe("requestCommentSummary", () => {
  test("summarizes the story and comments that the provider returns", async () => {
    const fakes = createFakes();

    expect(await requestCommentSummary(101, fakes)).toEqual(found);
    expect(fakes.provider.getStory).toHaveBeenCalledWith(101);
    expect(fakes.provider.getComments).toHaveBeenCalledWith(story);
    // getSummary saves under the ID of the story it is given.
    expect(fakes.summaryService.getSummary).toHaveBeenCalledWith(
      story,
      comments,
    );
  });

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

    expect(await requestCommentSummary(storyId, fakes)).toEqual(failure);
    expect(fakes.summaryService.getCachedSummary).not.toHaveBeenCalled();
    expect(fakes.provider.getStory).not.toHaveBeenCalled();
    expectNoSummaryGenerated(fakes);
  });

  test("rejects an ID the provider has no story for", async () => {
    const fakes = createFakes();

    expect(await requestCommentSummary(999, fakes)).toEqual(failure);
    expect(fakes.provider.getComments).not.toHaveBeenCalled();
    expectNoSummaryGenerated(fakes);
  });

  test("rejects a story with no comments left to summarize", async () => {
    const fakes = createFakes();
    fakes.provider.getComments.mockResolvedValue([]);

    expect(await requestCommentSummary(101, fakes)).toEqual(failure);
    expectNoSummaryGenerated(fakes);
  });

  test("returns the existing summary without asking Hacker News", async () => {
    const fakes = createFakes({ cached: summary });

    expect(await requestCommentSummary(101, fakes)).toEqual(found);
    expect(fakes.summaryService.getCachedSummary).toHaveBeenCalledWith(101);
    expect(fakes.provider.getStory).not.toHaveBeenCalled();
    expectNoSummaryGenerated(fakes);
  });

  test.each(["daily-cap", "visitor-limit", "monthly-budget"] as const)(
    "passes on why there is no new summary: %s",
    async (reason) => {
      const fakes = createFakes();
      const refused: SummaryResult = { status: "unavailable", reason };
      fakes.summaryService.getSummary.mockResolvedValue(refused);

      expect(await requestCommentSummary(101, fakes)).toEqual(refused);
    },
  );

  test.each(["getStory", "getComments"] as const)(
    "returns a failure and logs when %s fails",
    async (method) => {
      const fakes = createFakes();
      fakes.provider[method].mockRejectedValue(new Error("network down"));

      expect(await requestCommentSummary(101, fakes)).toEqual(failure);
      expect(consoleError).toHaveBeenCalledWith(
        "Error fetching the story or its discussion:",
        "network down",
      );
      expectNoSummaryGenerated(fakes);
    },
  );
});
