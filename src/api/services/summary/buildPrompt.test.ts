import { describe, expect, test } from "bun:test";
import type { TCommentItem } from "../hackernews/types";
import { buildPrompt } from "./buildPrompt";

// With four-digit IDs, the JSON around the text and the newline after it take 62
// characters, so each comment is sent as 3,000: 1,000 estimated tokens.
const comment = (id: number, parent: number, depth: number): TCommentItem => ({
  id,
  parent,
  depth,
  by: "a",
  text: "x".repeat(2938),
});

/** `count` comments at one depth, each replying to the matching parent. */
const level = (first: number, count: number, depth: number, parent: number) =>
  Array.from({ length: count }, (_, i) =>
    comment(first + i, parent + i, depth),
  );

/** A discussion in reading order, built from top-level comments and replies. */
function discussion(topLevel: number, replies: number, deepReplies: number) {
  const tops = level(1000, topLevel, 0, 9000);
  const first = level(2000, replies, 1, 1000);
  const second = level(3000, deepReplies, 2, 2000);

  return tops.flatMap((top, i) =>
    [top, first[i], second[i]].filter((item) => item !== undefined),
  );
}

const sent = ({ id, parent }: TCommentItem) =>
  `"id": ${id},\n  "parent": ${parent},`;

describe("buildPrompt", () => {
  test("includes the story title and each comment's ID and parent", () => {
    const { prompt } = buildPrompt("A story", [comment(2000, 1000, 1)]);

    expect(prompt).toContain("<story_title>\nA story\n</story_title>");
    expect(prompt).toContain('"id": 2000,\n  "parent": 1000,\n  "by": "a",');
  });

  test("keeps a large discussion of about 56k tokens whole", () => {
    const comments = discussion(30, 16, 10);
    const { prompt } = buildPrompt("A story", comments);

    expect(comments).toHaveLength(56);
    for (const item of comments) expect(prompt).toContain(sent(item));
  });

  test("cuts an oversized discussion to 100k tokens, deepest replies first", () => {
    const comments = discussion(60, 40, 30);
    const { prompt } = buildPrompt("A story", comments);

    const kept = comments.filter(({ depth }) => depth < 2);
    const dropped = comments.filter(({ depth }) => depth === 2);
    expect(kept).toHaveLength(100);
    for (const item of kept) expect(prompt).toContain(sent(item));
    for (const { id } of dropped) expect(prompt).not.toContain(`"id": ${id},`);
  });
});
