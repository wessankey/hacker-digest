import { describe, expect, test } from "bun:test";
import { getIneligibleReason, isOutdated } from "./rules";

const now = Date.parse("2026-06-30T12:00:00Z");
const seconds = (iso: string) => Date.parse(iso) / 1000;
const recent = seconds("2026-06-29T12:00:00Z");

describe("getIneligibleReason", () => {
  test.each([
    ["exactly 30 days old", "2026-05-31T12:00:00Z", undefined],
    ["a second over 30 days old", "2026-05-31T11:59:59Z", "too-old"],
    ["new", "2026-06-30T12:00:00Z", undefined],
  ] as const)("judges a story that is %s", (_, posted, reason) => {
    const story = { time: seconds(posted), descendants: 500 };

    expect(getIneligibleReason(story, now)).toBe(reason);
  });

  test.each([
    [0, "too-few-comments"],
    [49, "too-few-comments"],
    [50, undefined],
  ] as const)("judges a story with %i comments", (descendants, reason) => {
    expect(getIneligibleReason({ time: recent, descendants }, now)).toBe(
      reason,
    );
  });

  test("calls a story that fails both limits too old", () => {
    const story = { time: seconds("2024-01-01T00:00:00Z"), descendants: 3 };

    expect(getIneligibleReason(story, now)).toBe("too-old");
  });
});

describe("isOutdated", () => {
  test.each([
    ["the ticket's example", 60, 90, true],
    ["one comment short of the example", 60, 89, false],
    ["50% growth and exactly 20 new comments", 40, 60, true],
    ["50% growth but 19 new comments", 38, 57, false],
    ["100 new comments but under 50% growth", 201, 301, false],
    ["just over 50% growth of an odd count", 201, 302, true],
    ["no growth", 60, 60, false],
    ["fewer comments than before", 60, 40, false],
  ])("given %s", (_, before, after, expected) => {
    expect(isOutdated(before, after)).toBe(expected);
  });
});
