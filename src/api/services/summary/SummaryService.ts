import { generateText, Output } from "ai";
import { z } from "zod";
import { Story, TCommentItem } from "../hackernews/types";
import { summaryStore, SummaryStore, SummaryUsage } from "../storage";
import { buildPrompt } from "./buildPrompt";
import { keepKnownReferences } from "./keepKnownReferences";
import { SUMMARY_MODEL } from "./model";
import { instructions } from "./prompt";
import { commentSummarySchema, SummaryRecord, TSummaryService } from "./schema";

// Below the page's `maxDuration` of 300 seconds, leaving room to fetch the story
// (5 s) and discussion (20 s) and to use the database, so that the reader gets
// the error state rather than a dropped request.
export const GENERATION_TIMEOUT_MS = 240_000;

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
    // Saving this would keep a summary that lost every insight for good.
    if (
      generated.output.keyInsights.length > 0 &&
      content.keyInsights.length === 0
    ) {
      console.error(
        "Error generating summary:",
        "no key insight references a comment that was sent",
      );
      return undefined;
    }
    // The rest of the summary stands without them, so it is still saved.
    if (
      generated.output.disagreements.length > 0 &&
      content.disagreements.length === 0
    ) {
      console.warn(
        "Every disagreement was dropped for lack of known references:",
        story.id,
      );
    }
    const written = {
      content,
      model: SUMMARY_MODEL,
      commentCount: commentIds.length,
    };
    await this.store.saveSummary({
      storyId: story.id,
      ...written,
      ...generated.usage,
    });
    return { ...written, createdAt: new Date() };
  }

  async getCachedSummary(storyId: number): Promise<SummaryRecord | undefined> {
    return this.store.getSummary(storyId);
  }

  async getSentiments(storyIds: number[]) {
    return this.store.getSentiments(storyIds);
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

      const record: SummaryUsage = {
        inputTokens: usage.inputTokens ?? null,
        outputTokens: usage.outputTokens ?? null,
        reasoningTokens: usage.outputTokenDetails.reasoningTokens ?? null,
        costUsd: cost.data ?? null,
      };

      return { output, usage: record };
    } catch (error) {
      if (error instanceof Error) {
        console.error("Error generating summary:", error.message);
      }
    }

    return undefined;
  }
}
