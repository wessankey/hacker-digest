import { describe, expect, test } from "bun:test";
import { capitalizeString, formatCount } from "./string";

describe("capitalizeString", () => {
  test("uppercases the first character", () => {
    expect(capitalizeString("positive")).toBe("Positive");
  });

  test("returns an empty string unchanged", () => {
    expect(capitalizeString("")).toBe("");
  });
});

describe("formatCount", () => {
  test.each([
    [0, "0 points"],
    [1, "1 point"],
    [1415, "1,415 points"],
  ])("counts %d", (count, text) => {
    expect(formatCount(count, "point")).toBe(text);
  });
});
