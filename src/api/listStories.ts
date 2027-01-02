import type { HackerNewsProvider, Story } from "./services/hackernews/types";
import type {
  SentimentLabel,
  TSummaryService,
} from "./services/summary/schema";

// Long enough for an idle database to wake.
const SENTIMENTS_TIMEOUT_MS = 5000;

type Dependencies = {
  provider: Pick<HackerNewsProvider, "getBestStories">;
  // Only what reads saved summaries, so that listing can't generate one.
  summaryService: Pick<TSummaryService, "getSentiments">;
};

/** A story with its saved summary's sentiment, if it has one. */
export type ListedStory = Story & { sentiment?: SentimentLabel };

export type ListedStories = {
  stories: ListedStory[];
  /** In milliseconds. Ages are counted from it on both server and client. */
  listedAt: number;
};

export async function listStories({
  provider,
  summaryService,
}: Dependencies): Promise<ListedStories> {
  const stories = await provider.getBestStories();
  const listedAt = Date.now();

  try {
    const sentiments = await withTimeout(
      summaryService.getSentiments(stories.map(({ id }) => id)),
      SENTIMENTS_TIMEOUT_MS,
    );
    return {
      listedAt,
      stories: stories.map((story) => ({
        ...story,
        sentiment: sentiments.get(story.id),
      })),
    };
  } catch (error) {
    // The list is still worth showing without them.
    console.error("Error reading saved sentiments:", error);
    return { stories, listedAt };
  }
}

/**
 * Stops waiting, but doesn't cancel the work: Drizzle has no way to pass the
 * Neon driver an abort signal for one query.
 */
async function withTimeout<T>(work: Promise<T>, milliseconds: number) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error(`Timed out after ${milliseconds} ms`)),
      milliseconds,
    );
  });
  try {
    // The race also handles a rejection that comes after the timeout.
    return await Promise.race([work, timeout]);
  } finally {
    clearTimeout(timer);
  }
}
