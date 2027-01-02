import { commentSummary } from "@/mock/summary";
import { PGlite } from "@electric-sql/pglite";
import { customProvider } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  spyOn,
  test,
} from "bun:test";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import path from "node:path";
import { requestCommentSummary } from "./requestCommentSummary";
import type { Story } from "./services/hackernews/types";
import { createSummaryStore, type SummaryStore } from "./services/storage";
import { SUMMARY_MODEL } from "./services/summary/model";
import { SummaryService } from "./services/summary/SummaryService";

// The whole request against the committed migrations. Only Hacker News, the
// model and the scheduler are faked.
const client = new PGlite();
const db = drizzle(client);
// Two instances of the app, which share only the database.
const instances = [
  createSummaryStore(() => db),
  createSummaryStore(() => db),
] as const;

const answer = {
  ...commentSummary,
  keyInsights: [{ text: "A point.", commentIds: [201] }],
  disagreements: [],
  commentParaphrases: [{ commentId: 201, paraphrase: "Says one thing." }],
};

let model: MockLanguageModelV4;
/** Lets the model answer. Until then every call to it hangs. */
let finish: (outcome?: Error) => void;
let tasks: (() => Promise<void>)[];
/** One for each request that has begun to wait for another. */
let waiting: Set<symbol>;
const spies: ReturnType<typeof spyOn>[] = [];

beforeAll(async () => {
  await migrate(db, {
    migrationsFolder: path.join(import.meta.dir, "../../drizzle"),
  });
});

afterAll(async () => {
  await client.close();
});

/** A new model, which waits for `finish`. */
function useModel() {
  const finished = new Promise<Error | undefined>((resolve) => {
    finish = resolve;
  });
  model = new MockLanguageModelV4({
    doGenerate: async () => {
      const error = await finished;
      if (error) throw error;
      return {
        content: [{ type: "text", text: JSON.stringify(answer) }],
        finishReason: { unified: "stop", raw: undefined },
        usage: {
          inputTokens: {
            total: 1,
            noCache: 1,
            cacheRead: undefined,
            cacheWrite: undefined,
          },
          outputTokens: { total: 1, text: 1, reasoning: 0 },
        },
        warnings: [],
      };
    },
  });
  globalThis.AI_SDK_DEFAULT_PROVIDER = customProvider({
    languageModels: { [SUMMARY_MODEL]: model },
  });
}

beforeEach(() => {
  spies.push(
    spyOn(console, "error").mockImplementation(() => {}),
    spyOn(console, "log").mockImplementation(() => {}),
  );
  tasks = [];
  waiting = new Set();
  useModel();
});

afterEach(() => {
  spies.splice(0).forEach((spy) => spy.mockRestore());
  globalThis.AI_SDK_DEFAULT_PROVIDER = undefined;
});

/** Opens a story on one of the instances. */
function open(store: SummaryStore, id: number, descendants = 60) {
  const story: Story = {
    by: "alice",
    descendants,
    id,
    kids: [201],
    score: 10,
    time: Math.floor(Date.now() / 1000) - 3600,
    title: "Title",
    type: "story",
  };
  const request = Symbol();
  return requestCommentSummary(id, {
    provider: {
      getStory: async () => story,
      getComments: async () => [
        { id: 201, by: "bob", text: "A comment", parent: id, depth: 0 },
      ],
    },
    store,
    summaryService: new SummaryService(store),
    runAfterResponse: (task) => void tasks.push(task),
    sleep: () => {
      waiting.add(request);
      return Bun.sleep(1);
    },
  });
}

async function until(condition: () => boolean) {
  while (!condition()) await Bun.sleep(1);
}

const openOnBoth = (id: number, descendants?: number) =>
  [0, 1, 0, 1].map((instance) => open(instances[instance], id, descendants));

describe("simultaneous requests for one story", () => {
  test("make one AI call and all get its summary", async () => {
    const requests = openOnBoth(1);
    await until(() => model.doGenerateCalls.length > 0);
    // One that arrives while the summary is being generated.
    requests.push(open(instances[1], 1));
    finish();

    for (const result of await Promise.all(requests)) {
      expect(result).toEqual({ status: "summary", summary: answer });
    }
    expect(model.doGenerateCalls).toHaveLength(1);
    expect(await instances[1].isClaimed(1)).toBe(false);
  });

  test("all fail after one AI call if it fails, and a retry can succeed", async () => {
    const requests = openOnBoth(2);
    await until(() => waiting.size === 3);
    finish(new Error("model down"));

    for (const result of await Promise.all(requests)) {
      expect(result).toEqual({ status: "failed" });
    }
    expect(model.doGenerateCalls).toHaveLength(1);

    useModel();
    finish();
    expect(await open(instances[1], 2)).toEqual({
      status: "summary",
      summary: answer,
    });
  });

  test("refresh an outdated summary with one AI call", async () => {
    finish();
    await open(instances[0], 3, 60);
    expect(model.doGenerateCalls).toHaveLength(1);

    const results = await Promise.all(openOnBoth(3, 90));
    expect(results.every(({ status }) => status === "summary")).toBe(true);
    expect(tasks).toHaveLength(4);
    expect(model.doGenerateCalls).toHaveLength(1);

    await Promise.all(tasks.map((task) => task()));

    expect(model.doGenerateCalls).toHaveLength(2);
    expect(await instances[0].getSummary(3)).toEqual({
      content: answer,
      storyCommentCount: 90,
    });
  });

  test("take over once from a request that crashed", async () => {
    // A claim that has already expired, and is never released.
    await createSummaryStore(() => db, 0).claimStory(4);
    finish();

    for (const result of await Promise.all(openOnBoth(4))) {
      expect(result).toEqual({ status: "summary", summary: answer });
    }
    expect(model.doGenerateCalls).toHaveLength(1);
  });
});

test("a failed refresh keeps the saved summary", async () => {
  finish();
  await open(instances[0], 5, 60);
  const before = await instances[0].getSummary(5);
  model.doGenerate = async () => {
    throw new Error("model down");
  };

  await open(instances[1], 5, 90);
  await tasks[0]();

  expect(before).toBeDefined();
  expect(await instances[0].getSummary(5)).toEqual(before!);
  expect(await instances[0].isClaimed(5)).toBe(false);
});
