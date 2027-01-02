import { describe, expect, test } from "bun:test";
import { siteOf } from "./site";

describe("siteOf", () => {
  test.each([
    ["https://www.oldmapsonline.org/en/history/regions", "oldmapsonline.org"],
    ["https://blog.google/technology/", "blog.google"],
    ["http://example.com:8080/", "example.com"],
  ])("gives the site of %s", (url, site) => {
    expect(siteOf(url)).toBe(site);
  });

  test.each([[undefined], [""], ["not a link"], ["javascript:alert(1)"]])(
    "gives nothing for %p",
    (url) => {
      expect(siteOf(url)).toBeUndefined();
    },
  );
});
