import { generateText, Output } from "ai";
import { z } from "zod";
import { Story, TCommentItem } from "../hackernews/types";
import { summaryStore, SummaryStore } from "../storage";
import { buildPrompt } from "./buildPrompt";
import { keepKnownReferences } from "./keepKnownReferences";
import { SUMMARY_MODEL } from "./model";
import { instructions } from "./prompt";
import {
  CommentSummary,
  commentSummarySchema,
  TSummaryService,
} from "./schema";

// Before the page's `maxDuration` of 300 seconds, so that the reader gets the
// error state rather than a dropped request.
const GENERATION_TIMEOUT_MS = 270_000;

// AI Gateway reports the cost in USD as a string. The bounds on the digits keep
// out values the database can't hold.
const costSchema = z
  .string()
  .regex(/^\d{1,20}(\.\d{1,30})?([eE][+-]?\d{1,2})?$/);

export class SummaryService implements TSummaryService {
  constructor(private readonly store: SummaryStore = summaryStore) {}

  async getSummary(story: Story, comments: TCommentItem[]) {
    const { prompt, commentIds } = buildPrompt(story.title, comments);
    const generated = await this.generate(prompt);
    if (!generated) return undefined;

    const content = keepKnownReferences(generated.output, commentIds);
    await this.store.saveSummary({
      storyId: story.id,
      content,
      model: SUMMARY_MODEL,
      commentCount: commentIds.length,
      ...generated.usage,
    });
    return content;
  }

  async getCachedSummary(storyId: number): Promise<CommentSummary | undefined> {
    return this.store.getSummary(storyId);
  }

  private async generate(prompt: string) {
    try {
      const { output, usage, finalStep } = await generateText({
        model: SUMMARY_MODEL,
        instructions,
        prompt,
        output: Output.object({ schema: commentSummarySchema }),
        timeout: GENERATION_TIMEOUT_MS,
      });
      const cost = costSchema.safeParse(
        finalStep.providerMetadata?.gateway?.cost,
      );

      return {
        output,
        usage: {
          inputTokens: usage.inputTokens ?? null,
          outputTokens: usage.outputTokens ?? null,
          reasoningTokens: usage.outputTokenDetails.reasoningTokens ?? null,
          costUsd: cost.data ?? null,
        },
      };
    } catch (error) {
      if (error instanceof Error) {
        console.error("Error generating summary:", error.message);
      }
    }

    return undefined;
  }
}
