import { describe, expect, test } from "bun:test";
import { splitTitle } from "./splitTitle";

describe("splitTitle", () => {
  test.each([
    ["Sora is here", "Sora is ", "here"],
    ["Sora", "", "Sora"],
    ["On internationalization", "On internationalizat", "ion"],
  ])("splits %p", (title, start, end) => {
    expect(splitTitle(title)).toEqual({ start, end });
  });
});
