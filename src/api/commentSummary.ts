"use server";

import { requestCommentSummary } from "./requestCommentSummary";
import { createProvider } from "./services/hackernews";
import { createSummaryService } from "./services/summary";

// Every export of this file is an endpoint the browser can call.
export async function fetchCommentSummary(storyId: number) {
  return requestCommentSummary(storyId, {
    provider: createProvider(),
    summaryService: createSummaryService(),
  });
}
