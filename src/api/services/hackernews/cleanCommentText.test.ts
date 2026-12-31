import { describe, expect, test } from "bun:test";
import { cleanCommentText } from "./cleanCommentText";

describe("cleanCommentText", () => {
  test("turns paragraph tags into paragraph breaks", () => {
    expect(cleanCommentText("First.<p>Second.<p>Third.")).toBe(
      "First.\n\nSecond.\n\nThird.",
    );
  });

  test("replaces a link with the full URL it points to", () => {
    const html =
      'See <a href="https:&#x2F;&#x2F;example.com&#x2F;a&#x2F;long?x=1&amp;y=2" rel="nofollow">https:&#x2F;&#x2F;example.com&#x2F;a&#x2F;lo...</a>.';

    expect(cleanCommentText(html)).toBe(
      "See https://example.com/a/long?x=1&y=2.",
    );
  });

  test("keeps code with its whitespace, including at the start", () => {
    const html =
      "<p><pre><code>  if (a &lt; b) {\n      go();\n  }\n</code></pre>\n";

    expect(cleanCommentText(html)).toBe("  if (a < b) {\n      go();\n  }");
  });

  test("removes other tags", () => {
    expect(cleanCommentText("This is <i>very</i> good")).toBe(
      "This is very good",
    );
  });

  test("decodes entities last, so escaped markup stays as text", () => {
    expect(
      cleanCommentText("I&#x27;d use a &lt;div&gt; or &amp;lt; here"),
    ).toBe("I'd use a <div> or &lt; here");
  });
});
