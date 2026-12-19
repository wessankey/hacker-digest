import { describe, expect, test } from "bun:test";
import { capitalizeString } from "./string";

describe("capitalizeString", () => {
  test("uppercases the first character", () => {
    expect(capitalizeString("positive")).toBe("Positive");
  });

  test("returns an empty string unchanged", () => {
    expect(capitalizeString("")).toBe("");
  });
});
