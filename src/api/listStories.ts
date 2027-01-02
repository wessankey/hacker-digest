import type { HackerNewsProvider, Story } from "./services/hackernews/types";
import type {
  SentimentLabel,
  TSummaryService,
} from "./services/summary/schema";

type Dependencies = {
  provider: Pick<HackerNewsProvider, "getBestStories">;
  // Only what reads saved summaries, so that listing can't generate one.
  summaryService: Pick<TSummaryService, "getSentiments">;
};

/** A story with its saved summary's sentiment, if it has one. */
export type ListedStory = Story & { sentiment?: SentimentLabel };

export type StoryList = {
  stories: ListedStory[];
  /** In milliseconds. Ages are counted from it on both server and client. */
  listedAt: number;
};

export async function listStories({
  provider,
  summaryService,
}: Dependencies): Promise<StoryList> {
  const stories = await provider.getBestStories();
  const listedAt = Date.now();

  try {
    const sentiments = await summaryService.getSentiments(
      stories.map(({ id }) => id),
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
    console.error(
      "Error reading saved sentiments:",
      error instanceof Error ? error.message : error,
    );
    return { stories, listedAt };
  }
}
