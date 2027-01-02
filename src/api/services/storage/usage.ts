import { and, eq, sql } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { dailySpend, dailyVisitorSummaries } from "./schema";

/**
 * Daily counts behind the limits on new summaries. Days are "YYYY-MM-DD" and
 * amounts are decimal strings in USD.
 *
 * Requests run on separate servers and the HTTP driver has no interactive
 * transactions, so every check and its count are one conditional statement.
 */
export type UsageStore = {
  /** Counts one more summary, unless the visitor already has `limit`. */
  countVisitorSummary: (
    day: string,
    visitorId: string,
    limit: number,
  ) => Promise<boolean>;
  /** Takes back one counted summary. */
  uncountVisitorSummary: (day: string, visitorId: string) => Promise<void>;
  /** Adds `amountUsd` if less than `capUsd` is spent, even if it then goes over. */
  reserveSpend: (
    day: string,
    amountUsd: string,
    capUsd: string,
  ) => Promise<boolean>;
  /** Replaces a reserved amount with the actual one. */
  settleSpend: (
    day: string,
    reservedUsd: string,
    actualUsd: string,
  ) => Promise<void>;
};

export function createUsageStore(
  getDatabase: () => PgDatabase<PgQueryResultHKT>,
): UsageStore {
  return {
    async countVisitorSummary(day, visitorId, limit) {
      const counted = await getDatabase()
        .insert(dailyVisitorSummaries)
        .values({ day, visitorId, summaryCount: 1 })
        .onConflictDoUpdate({
          target: [dailyVisitorSummaries.day, dailyVisitorSummaries.visitorId],
          set: { summaryCount: sql`${dailyVisitorSummaries.summaryCount} + 1` },
          setWhere: sql`${dailyVisitorSummaries.summaryCount} < ${limit}`,
        })
        .returning({ day: dailyVisitorSummaries.day });
      return counted.length > 0;
    },

    async uncountVisitorSummary(day, visitorId) {
      await getDatabase()
        .update(dailyVisitorSummaries)
        .set({ summaryCount: sql`${dailyVisitorSummaries.summaryCount} - 1` })
        .where(
          and(
            eq(dailyVisitorSummaries.day, day),
            eq(dailyVisitorSummaries.visitorId, visitorId),
          ),
        );
    },

    async reserveSpend(day, amountUsd, capUsd) {
      const reserved = await getDatabase()
        .insert(dailySpend)
        .values({ day, spentUsd: amountUsd })
        .onConflictDoUpdate({
          target: dailySpend.day,
          set: {
            spentUsd: sql`${dailySpend.spentUsd} + ${amountUsd}::numeric`,
          },
          setWhere: sql`${dailySpend.spentUsd} < ${capUsd}::numeric`,
        })
        .returning({ day: dailySpend.day });
      return reserved.length > 0;
    },

    async settleSpend(day, reservedUsd, actualUsd) {
      await getDatabase()
        .update(dailySpend)
        .set({
          spentUsd: sql`${dailySpend.spentUsd} - ${reservedUsd}::numeric + ${actualUsd}::numeric`,
        })
        .where(eq(dailySpend.day, day));
    },
  };
}
