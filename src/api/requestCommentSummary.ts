import type { HackerNewsProvider, Story } from "./services/hackernews/types";
import type { SummaryStore } from "./services/storage";
import {
  getIneligibleReason,
  isOutdated,
  type IneligibleReason,
} from "./services/summary/rules";
import type {
  CommentSummary,
  TSummaryService,
} from "./services/summary/schema";

// Longer than the request holding the claim can take to fetch the discussion
// (DISCUSSION_TIMEOUT_MS) and generate the summary (GENERATION_TIMEOUT_MS), but
// short enough to answer, after fetching the story (ITEM_TIMEOUT_MS), within the
// page's `maxDuration`.
export const WAIT_TIMEOUT_MS = 270_000;
const POLL_INTERVAL_MS = 2000;

export type SummaryResult =
  | { status: "summary"; summary: CommentSummary }
  | { status: "ineligible"; reason: IneligibleReason }
  | { status: "failed" };

type Dependencies = {
  provider: Pick<HackerNewsProvider, "getStory" | "getComments">;
  store: Omit<SummaryStore, "saveSummary">;
  summaryService: TSummaryService;
  /** Runs a task once the reader has their response: `after` from Next.js. */
  runAfterResponse: (task: () => Promise<void>) => void;
  now?: () => number;
  sleep?: (ms: number) => Promise<unknown>;
};

/**
 * `storyId` comes from the browser and is untrusted. Everything else about the
 * story is fetched on the server.
 */
export async function requestCommentSummary(
  storyId: unknown,
  dependencies: Dependencies,
): Promise<SummaryResult> {
  if (
    typeof storyId !== "number" ||
    !Number.isSafeInteger(storyId) ||
    storyId <= 0
  ) {
    return { status: "failed" };
  }

  const { provider, store, runAfterResponse, now = Date.now } = dependencies;
  const [saved, story] = await Promise.all([
    store.getSummary(storyId),
    fetchStory(storyId, provider),
  ]);
  const ineligibleReason = story && getIneligibleReason(story, now());

  if (saved) {
    if (
      story &&
      !ineligibleReason &&
      isOutdated(saved.storyCommentCount, story.descendants)
    ) {
      runAfterResponse(() => refresh(story, dependencies));
    }
    return { status: "summary", summary: saved.content };
  }

  if (!story) return { status: "failed" };
  if (ineligibleReason) {
    return { status: "ineligible", reason: ineligibleReason };
  }

  const token = await store.claimStory(storyId);
  const summary = token
    ? await generate(story, token, dependencies)
    : await waitForSummary(storyId, dependencies);
  return summary ? { status: "summary", summary } : { status: "failed" };
}

async function fetchStory(
  storyId: number,
  provider: Dependencies["provider"],
): Promise<Story | undefined> {
  try {
    return await provider.getStory(storyId);
  } catch (error) {
    logError("Error fetching the story:", error);
    return undefined;
  }
}

/** Runs after the response, so nothing is left to handle a rejection. */
async function refresh(story: Story, dependencies: Dependencies) {
  try {
    const token = await dependencies.store.claimStory(story.id);
    if (token) await generate(story, token, dependencies);
  } catch (error) {
    logError("Error refreshing the summary:", error);
  }
}

/** Never rejects, and always gives up the claim. */
async function generate(
  story: Story,
  token: string,
  { provider, store, summaryService }: Dependencies,
): Promise<CommentSummary | undefined> {
  try {
    // Another request may have finished between this one's first look and its
    // claim.
    const saved = await store.getSummary(story.id);
    if (saved && !isOutdated(saved.storyCommentCount, story.descendants)) {
      return saved.content;
    }

    const comments = await provider.getComments(story);
    // Every comment may be dead or deleted, which leaves nothing to summarize.
    if (comments.length === 0) return undefined;

    return await summaryService.generateSummary(story, comments, token);
  } catch (error) {
    logError("Error generating the summary:", error);
    return undefined;
  } finally {
    await store
      .releaseClaim(story.id, token)
      // The claim then expires by itself.
      .catch((error) => logError("Error releasing the claim:", error));
  }
}

/**
 * Waits for the request that holds the claim. Never takes over from it, as too
 * little time may be left: if it fails or crashes, the reader can retry.
 */
async function waitForSummary(
  storyId: number,
  {
    store,
    now = Date.now,
    sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  }: Dependencies,
): Promise<CommentSummary | undefined> {
  const deadline = now() + WAIT_TIMEOUT_MS;
  let pollHasFailed = false;
  for (;;) {
    try {
      // In this order, because the summary is saved before the claim is
      // released: no claim and then no summary means that the request failed.
      const claimed = await store.isClaimed(storyId);
      const saved = await store.getSummary(storyId);
      if (saved) return saved.content;
      if (!claimed) return undefined;
    } catch (error) {
      // The other request may still be generating. Only the first failure is
      // logged, as there can be over a hundred.
      if (!pollHasFailed) logError("Error polling for the summary:", error);
      pollHasFailed = true;
    }
    if (now() >= deadline) return undefined;

    await sleep(POLL_INTERVAL_MS);
  }
}

function logError(message: string, error: unknown) {
  console.error(message, error instanceof Error ? error.message : error);
}
