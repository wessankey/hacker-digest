import { generateText, Output } from "ai";
import { createSummary, getSummary } from "../cache";
import { Story, TCommentItem } from "../hackernews/types";
import { buildPrompt } from "./buildPrompt";
import {
  CommentSummary,
  commentSummarySchema,
  TSummaryService,
} from "./schema";

export class SummaryService implements TSummaryService {
  async getSummary(story: Story, comments: TCommentItem[]) {
    const summary = await this.summarizeComments(story.title, comments);
    if (summary) {
      await createSummary(story.id, summary);
      return summary;
    }
  }

  async getCachedSummary(storyId: number): Promise<CommentSummary | undefined> {
    const cachedSummary = await getSummary(storyId);
    if (cachedSummary) return cachedSummary;
  }

  async summarizeComments(
    title: string,
    comments: TCommentItem[],
  ): Promise<CommentSummary | undefined> {
    const prompt = buildPrompt(title, comments);

    try {
      const { output } = await generateText({
        model: "openai/gpt-4o-mini",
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
