import { commentSummary } from "@/mock/summary";
import { CommentSummary, SummaryResult, TSummaryService } from "./schema";

export class MockSummaryService implements TSummaryService {
  async getSummary(): Promise<SummaryResult> {
    return { status: "summary", summary: commentSummary };
  }

  async getCachedSummary(): Promise<CommentSummary | undefined> {
    return undefined;
  }
}
