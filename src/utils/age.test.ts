import { describe, expect, test } from "bun:test";
import { longAge, shortAge, timeAgo } from "./age";

const minutes = (count: number) => count * 60_000;
const hours = (count: number) => minutes(count * 60);
const days = (count: number) => hours(count * 24);

describe("ages", () => {
  test.each([
    [minutes(1), "1 minute", "1m"],
    [minutes(59.9), "59 minutes", "59m"],
    [hours(1), "1 hour", "1h"],
    [hours(23.9), "23 hours", "23h"],
    [hours(30), "1 day", "1d"],
    [days(364), "364 days", "364d"],
    [days(800), "2 years", "2y"],
  ])("gives %d ms in its largest whole unit", (age, long, short) => {
    expect(longAge(age)).toBe(long);
    expect(shortAge(age)).toBe(short);
    expect(timeAgo(age)).toBe(`${long} ago`);
  });

  test.each([
    ["under a minute", 20_000],
    ["in the future, by a clock that is behind", -hours(2)],
  ])("handles a time %s", (_, age) => {
    expect(timeAgo(age)).toBe("just now");
    expect(shortAge(age)).toBe("1m");
  });
});
