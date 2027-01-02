import type { ListedStory } from "@/api/listStories";
import type { CommentSummary } from "@/api/services/summary/schema";
import { describe, expect, test } from "bun:test";
import { createRef } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { StoryView, type SummaryState } from "./StoryView";

const story: ListedStory = {
  by: "alice",
  descendants: 525,
  id: 101,
  kids: [201],
  score: 10,
  time: 1_700_000_000,
  title: "A story",
  type: "story",
  url: "https://www.example.com/article",
};

const content: CommentSummary = {
  summary: ["A paragraph."],
  sentiment: { label: "neutral", reason: "Balanced." },
  keyInsights: [{ text: "A point.", commentIds: [201, 202] }],
  disagreements: [
    {
      question: "Which?",
      sides: [
        { name: "This", argument: "This one.", commentIds: [201] },
        { name: "That", argument: "That one.", commentIds: [202] },
      ],
    },
  ],
  commentParaphrases: [{ commentId: 201, paraphrase: "Says a thing." }],
};

const ready = (overrides: Partial<CommentSummary> = {}): SummaryState => ({
  status: "ready",
  receivedAt: Date.parse("2026-12-30T11:00:00Z"),
  summary: {
    content: { ...content, ...overrides },
    model: "provider/model",
    createdAt: new Date("2026-12-30T08:00:00Z"),
    commentCount: 498,
  },
});

const render = (state: SummaryState, overrides: Partial<ListedStory> = {}) =>
  renderToStaticMarkup(
    <StoryView
      story={{ ...story, ...overrides }}
      listedAt={(story.time + 5 * 60 * 60) * 1000}
      state={state}
      headingRef={createRef()}
      onRetry={() => {}}
      onReturn={() => {}}
    />,
  );

const linksIn = (html: string) =>
  [...html.matchAll(/<a href="([^"]*)"[^>]*>(.*?)<\/a>/g)].map(
    ([, href, inner]) => [href, inner.replace(/<[^>]+>/g, "")],
  );

const comment = (id: number) => `https://news.ycombinator.com/item?id=${id}`;

describe("StoryView", () => {
  test("links to the article, the discussion and each comment, paraphrased or not", () => {
    expect(linksIn(render(ready()))).toEqual([
      ["https://www.example.com/article", "example.com"],
      [comment(101), "525 comments"],
      [comment(201), "1 Says a thing."],
      [comment(202), "2 Read this comment on Hacker News"],
      [comment(201), "3 Says a thing."],
      [comment(202), "4 Read this comment on Hacker News"],
    ]);
  });

  test("links only to the discussion for a story without a link", () => {
    expect(linksIn(render({ status: "loading" }, { url: undefined }))).toEqual([
      [comment(101), "525 comments"],
    ]);
  });

  test("says when, by what and from how many comments the summary was written", () => {
    expect(render(ready())).toContain(
      "Summarized 3 hours ago by provider/model. Covers 498 of 525 comments.",
    );
  });

  test("says when there are no key insights or disagreements", () => {
    const noInsights = "No key insights for this discussion.";
    const noDisagreements = "No notable disagreements in this discussion.";

    const empty = render(ready({ keyInsights: [], disagreements: [] }));
    expect(empty).toContain(noInsights);
    expect(empty).toContain(noDisagreements);

    const full = render(ready());
    expect(full).not.toContain(noInsights);
    expect(full).not.toContain(noDisagreements);
  });

  test("offers to try again after an error", () => {
    const html = render({ status: "error" });

    expect(html).toContain("Couldn’t generate the summary.");
    expect(html).toMatch(/<button[^>]*>Try again<\/button>/);
  });
});
