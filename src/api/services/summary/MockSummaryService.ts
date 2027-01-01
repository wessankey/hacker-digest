import { commentSummary } from "@/mock/summary";
import { CommentSummary, TSummaryService } from "./schema";

export class MockSummaryService implements TSummaryService {
  async getSummary(): Promise<CommentSummary> {
    return commentSummary;
  }

  async getCachedSummary(): Promise<CommentSummary | undefined> {
    return undefined;
  }
}
