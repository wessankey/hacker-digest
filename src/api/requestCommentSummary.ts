import type { HackerNewsProvider } from "./services/hackernews/types";
import type { SummaryRecord, TSummaryService } from "./services/summary/schema";

type Dependencies = {
  provider: Pick<HackerNewsProvider, "getStory" | "getComments">;
  summaryService: Pick<TSummaryService, "getCachedSummary" | "getSummary">;
};

/**
 * `storyId` comes from the browser and is untrusted. Everything else about the
 * story is fetched on the server.
 */
export async function requestCommentSummary(
  storyId: unknown,
  { provider, summaryService }: Dependencies,
): Promise<SummaryRecord | undefined> {
  if (
    typeof storyId !== "number" ||
    !Number.isSafeInteger(storyId) ||
    storyId <= 0
  ) {
    return undefined;
  }

  const cachedSummary = await summaryService.getCachedSummary(storyId);
  if (cachedSummary) return cachedSummary;

  let story, comments;
  try {
    story = await provider.getStory(storyId);
    if (!story) return undefined;
    comments = await provider.getComments(story);
  } catch (error) {
    if (error instanceof Error) {
      console.error(
        "Error fetching the story or its discussion:",
        error.message,
      );
    }
    return undefined;
  }

  // Every comment may be dead or deleted, which leaves nothing to summarize.
  if (comments.length === 0) return undefined;

  return await summaryService.getSummary(story, comments);
}
