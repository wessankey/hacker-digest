import { generateText, Output } from "ai";
import { Story, TCommentItem } from "../hackernews/types";
import { summaryStore, SummaryStore } from "../storage";
import { buildPrompt } from "./buildPrompt";
import {
  CommentSummary,
  commentSummarySchema,
  TSummaryService,
} from "./schema";

const MODEL = "openai/gpt-4o-mini";

export class SummaryService implements TSummaryService {
  constructor(private readonly store: SummaryStore = summaryStore) {}

  async getSummary(story: Story, comments: TCommentItem[]) {
    const summary = await this.summarizeComments(story.title, comments);
    if (summary) {
      await this.store.saveSummary({
        storyId: story.id,
        content: summary,
        model: MODEL,
        // Every comment given to summarizeComments goes into the prompt.
        commentCount: comments.length,
      });
      return summary;
    }
  }

  async getCachedSummary(storyId: number): Promise<CommentSummary | undefined> {
    return this.store.getSummary(storyId);
  }

  async summarizeComments(
    title: string,
    comments: TCommentItem[],
  ): Promise<CommentSummary | undefined> {
    const prompt = buildPrompt(title, comments);

    try {
      const { output } = await generateText({
        model: MODEL,
        instructions:
          "You are a helpful assistant that summarizes comments from a Hacker News story.",
        prompt: prompt,
        output: Output.object({ schema: commentSummarySchema }),
      });

      return output;
    } catch (error) {
      if (error instanceof Error) {
        console.error("Error generating summary:", error.message);
      }
    }

    return undefined;
  }
}
