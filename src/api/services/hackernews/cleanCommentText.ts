import { decode } from "html-entities";

/** Turns the HTML of a Hacker News comment into plain text. */
export function cleanCommentText(html: string): string {
  const text = html
    // Hacker News truncates the visible text of long links, so keep the href.
    .replace(/<a\s[^>]*?href="([^"]*)"[^>]*>[\s\S]*?<\/a>/g, "$1")
    .replace(/<p>/g, "\n\n")
    .replace(/<[^>]*>/g, "")
    // Not `trim()`: a comment can open with indented code.
    .replace(/^\n+/, "")
    .trimEnd();

  // Last, so that escaped markup such as `&lt;div&gt;` isn't removed as a tag.
  return decode(text);
}
