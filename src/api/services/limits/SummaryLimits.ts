import type { UsageStore } from "../storage/usage";
import { createVisitorId } from "./visitorId";

export const DAILY_CAP_USD = "1";
export const DAILY_SUMMARIES_PER_VISITOR = 5;
/**
 * Counted for a call until its actual cost is known, and for good if it never
 * is. Slightly above what the most expensive summaries cost.
 */
export const RESERVED_USD = "0.5";

/** One AI call that has been counted. Neither method ever rejects. */
export type Reservation = {
  /** Counts the actual cost instead of the reserved amount. */
  settle: (costUsd: string) => Promise<void>;
  /** Gives back the amount and the visitor's summary: no call was made. */
  release: () => Promise<void>;
};

export type Admission =
  { reservation: Reservation } | { refused: "daily-cap" | "visitor-limit" };

export type SummaryLimits = {
  /**
   * Counts a new summary against both limits before its AI call. Rejects if
   * they can't be checked, in which case the call must not be made.
   */
  admit: () => Promise<Admission>;
};

type Dependencies = {
  store: UsageStore;
  getIpHeader: () => Promise<string | null>;
  getSecret: () => string | undefined;
  now: () => Date;
};

/** The limits hold for this call already, so failing to adjust them is not fatal. */
async function adjust(change: Promise<void>) {
  try {
    await change;
  } catch (error) {
    if (error instanceof Error) {
      console.error("Error adjusting the daily usage:", error.message);
    }
  }
}

export function createSummaryLimits({
  store,
  getIpHeader,
  getSecret,
  now,
}: Dependencies): SummaryLimits {
  return {
    async admit() {
      const secret = getSecret();
      if (!secret) {
        throw new Error(
          "VISITOR_ID_SECRET is not set. It is required to limit new summaries.",
        );
      }
      // Kept for the whole call, which may end after midnight.
      const day = now().toISOString().slice(0, 10);
      const visitorId = createVisitorId(await getIpHeader(), day, secret);

      const withinLimit = await store.countVisitorSummary(
        day,
        visitorId,
        DAILY_SUMMARIES_PER_VISITOR,
      );
      if (!withinLimit) return { refused: "visitor-limit" };

      const giveBackSummary = () =>
        adjust(store.uncountVisitorSummary(day, visitorId));

      let withinCap;
      try {
        withinCap = await store.reserveSpend(day, RESERVED_USD, DAILY_CAP_USD);
      } catch (error) {
        await giveBackSummary();
        throw error;
      }
      if (!withinCap) {
        await giveBackSummary();
        return { refused: "daily-cap" };
      }

      const settle = (costUsd: string) =>
        adjust(store.settleSpend(day, RESERVED_USD, costUsd));
      return {
        reservation: {
          settle,
          release: async () => {
            await Promise.all([settle("0"), giveBackSummary()]);
          },
        },
      };
    },
  };
}
