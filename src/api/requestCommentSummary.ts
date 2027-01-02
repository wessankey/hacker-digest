import type { HackerNewsProvider } from "./services/hackernews/types";
import {
  type SummaryResult,
  type TSummaryService,
  unavailable,
} from "./services/summary/schema";

type Dependencies = {
  provider: Pick<HackerNewsProvider, "getStory" | "getComments">;
  summaryService: TSummaryService;
};

/**
 * `storyId` comes from the browser and is untrusted. Everything else about the
 * story is fetched on the server.
 */
export async function requestCommentSummary(
  storyId: unknown,
  { provider, summaryService }: Dependencies,
): Promise<SummaryResult> {
  if (
    typeof storyId !== "number" ||
    !Number.isSafeInteger(storyId) ||
    storyId <= 0
  ) {
    return unavailable("failure");
  }

  // A saved summary is returned as it is, before and whatever the limits say.
  const cachedSummary = await summaryService.getCachedSummary(storyId);
  if (cachedSummary) return { status: "summary", summary: cachedSummary };

  let story, comments;
  try {
    story = await provider.getStory(storyId);
    if (!story) return unavailable("failure");
    comments = await provider.getComments(story);
  } catch (error) {
    if (error instanceof Error) {
      console.error(
        "Error fetching the story or its discussion:",
        error.message,
      );
    }
    return unavailable("failure");
  }

  // Every comment may be dead or deleted, which leaves nothing to summarize.
  if (comments.length === 0) return unavailable("failure");

  return await summaryService.getSummary(story, comments);
}
