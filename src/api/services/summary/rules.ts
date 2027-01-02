import type { Story } from "../hackernews/types";

export const MAX_AGE_DAYS = 30;
export const MIN_COMMENTS = 50;
const MIN_NEW_COMMENTS = 20;
const MIN_GROWTH = 1.5;

const DAY_MS = 24 * 60 * 60 * 1000;

export type IneligibleReason = "too-old" | "too-few-comments";

/** Returns nothing for an eligible story. `now` is in milliseconds. */
export function getIneligibleReason(
  story: Pick<Story, "time" | "descendants">,
  now: number,
): IneligibleReason | undefined {
  // Hacker News gives the time in seconds.
  if (now - story.time * 1000 > MAX_AGE_DAYS * DAY_MS) return "too-old";
  if (story.descendants < MIN_COMMENTS) return "too-few-comments";
  return undefined;
}

/**
 * Both counts are Hacker News's own total for the story, except that for a
 * summary saved before that was recorded, `countWhenMade` is the number of
 * comments sent to the model. That is usually fewer, so such a summary may count
 * as outdated sooner.
 */
export function isOutdated(countWhenMade: number, countNow: number) {
  return (
    countNow - countWhenMade >= MIN_NEW_COMMENTS &&
    countNow >= countWhenMade * MIN_GROWTH
  );
}
