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
    const { prompt, commentCount } = buildPrompt(story.title, comments);
    const summary = await this.generate(prompt);
    if (summary) {
      await this.store.saveSummary({
        storyId: story.id,
        content: summary,
        model: MODEL,
        commentCount,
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
    return this.generate(buildPrompt(title, comments).prompt);
  }

  private async generate(prompt: string): Promise<CommentSummary | undefined> {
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
