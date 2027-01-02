import { commentSummary, savedSummaries } from "@/mock/summary";
import type { Story, TCommentItem } from "../hackernews/types";
import { SUMMARY_MODEL } from "./model";
import type { SentimentLabel, SummaryRecord, TSummaryService } from "./schema";

export class MockSummaryService implements TSummaryService {
  async getSummary(
    _story: Story,
    comments: TCommentItem[],
  ): Promise<SummaryRecord> {
    return {
      content: commentSummary,
      model: SUMMARY_MODEL,
      createdAt: new Date(),
      commentCount: comments.length,
    };
  }

  async getCachedSummary(storyId: number): Promise<SummaryRecord | undefined> {
    return savedSummaries.get(storyId);
  }

  async getSentiments(storyIds: number[]) {
    const sentiments = new Map<number, SentimentLabel>();
    for (const id of storyIds) {
      const saved = savedSummaries.get(id);
      if (saved) sentiments.set(id, saved.content.sentiment.label);
    }
    return sentiments;
  }
}
