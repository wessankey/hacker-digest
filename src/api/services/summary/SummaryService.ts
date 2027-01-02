import { generateText, Output } from "ai";
import { z } from "zod";
import { Story, TCommentItem } from "../hackernews/types";
import { type Reservation, summaryLimits, type SummaryLimits } from "../limits";
import { summaryStore, SummaryStore, SummaryUsage } from "../storage";
import { buildPrompt } from "./buildPrompt";
import { isGatewayBudgetError } from "./isGatewayBudgetError";
import { keepKnownReferences } from "./keepKnownReferences";
import { SUMMARY_MODEL } from "./model";
import { instructions } from "./prompt";
import {
  CommentSummary,
  commentSummarySchema,
  SummaryResult,
  TSummaryService,
  unavailable,
} from "./schema";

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
  constructor(
    private readonly store: SummaryStore = summaryStore,
    private readonly limits: SummaryLimits = summaryLimits,
  ) {}

  async getSummary(
    story: Story,
    comments: TCommentItem[],
  ): Promise<SummaryResult> {
    const { prompt, commentIds } = buildPrompt(story.title, comments);

    let admission;
    try {
      admission = await this.limits.admit();
    } catch (error) {
      // Without the limits there is no telling what a call would add up to.
      if (error instanceof Error) {
        console.error("Error checking the summary limits:", error.message);
      }
      return unavailable("failure");
    }
    if ("refused" in admission) return unavailable(admission.refused);

    const generated = await this.generate(prompt, admission.reservation);
    if ("status" in generated) return generated;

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
      return unavailable("failure");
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
    await this.store.saveSummary({
      storyId: story.id,
      content,
      model: SUMMARY_MODEL,
      commentCount: commentIds.length,
      ...generated.usage,
    });
    return { status: "summary", summary: content };
  }

  async getCachedSummary(storyId: number): Promise<CommentSummary | undefined> {
    return this.store.getSummary(storyId);
  }

  private async generate(prompt: string, reservation: Reservation) {
    const billed: { costUsd: string | null } = { costUsd: null };
    try {
      const { output, usage } = await generateText({
        model: SUMMARY_MODEL,
        instructions,
        prompt,
        output: Output.object({ schema: commentSummarySchema }),
        timeout: GENERATION_TIMEOUT_MS,
        // One admission covers one AI call. A failed attempt may have been
        // billed, and its cost would be lost if another followed.
        maxRetries: 0,
        // Called before the output is checked, so the cost of an answer that is
        // then rejected is known too.
        onStepEnd: ({ providerMetadata }) => {
          const cost = costSchema.safeParse(providerMetadata?.gateway?.cost);
          billed.costUsd = cost.data ?? null;
        },
      });

      const record: SummaryUsage = {
        inputTokens: usage.inputTokens ?? null,
        outputTokens: usage.outputTokens ?? null,
        reasoningTokens: usage.outputTokenDetails.reasoningTokens ?? null,
        costUsd: billed.costUsd,
      };

      return { output, usage: record };
    } catch (error) {
      if (error instanceof Error) {
        console.error("Error generating summary:", error.message);
      }
      if (isGatewayBudgetError(error)) {
        await reservation.release();
        return unavailable("monthly-budget");
      }
      return unavailable("failure");
    } finally {
      // With no known cost, the whole reservation stays counted.
      if (billed.costUsd !== null) await reservation.settle(billed.costUsd);
    }
  }
}
