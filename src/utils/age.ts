import { formatCount } from "./string";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const units = [
  ["year", 365 * DAY],
  ["day", DAY],
  ["hour", HOUR],
  ["minute", MINUTE],
] as const;

/** The largest whole unit in an age, such as 1 day for 30 hours. At least a minute. */
function largestUnit(milliseconds: number) {
  const age = Math.max(milliseconds, MINUTE);
  const [name, length] = units.find(([, length]) => age >= length)!;
  return { name, count: Math.floor(age / length) };
}

/** "5 hours" */
export function longAge(milliseconds: number) {
  const { name, count } = largestUnit(milliseconds);
  return formatCount(count, name);
}

/** "5h" */
export function shortAge(milliseconds: number) {
  const { name, count } = largestUnit(milliseconds);
  return `${count}${name[0]}`;
}

/** "5 hours ago", or "just now", which also covers clocks that disagree. */
export function timeAgo(milliseconds: number) {
  return milliseconds < MINUTE ? "just now" : `${longAge(milliseconds)} ago`;
}
