import type { ListedStory } from "@/api/listStories";
import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { StoryList } from "./StoryList";

const story: ListedStory = {
  by: "alice",
  descendants: 1,
  id: 101,
  kids: [201],
  score: 1415,
  time: 1_700_000_000,
  title: "A story",
  type: "story",
  url: "https://www.example.com/article",
};

/** The list's text, without markup, for a list holding only this story. */
const textOf = (overrides: Partial<ListedStory>) =>
  renderToStaticMarkup(
    <StoryList
      stories={[{ ...story, ...overrides }]}
      listedAt={(story.time + 5 * 60 * 60) * 1000}
      onSelect={() => {}}
    />,
  ).replace(/<[^>]+>/g, "");

describe("StoryList", () => {
  test.each([
    ["positive", "A story Sentiment: Positive"],
    ["neutral", "A story Sentiment: Neutral"],
    ["negative", "A story Sentiment: Negative"],
    [undefined, "A story No summary"],
  ] as const)("tags a story whose sentiment is %p", (sentiment, text) => {
    expect(textOf({ sentiment })).toContain(text);
  });

  test("shows comments, points, age and site", () => {
    expect(textOf({})).toEndWith("1 comment 1,415 points 5h example.com");
  });

  test("shows no site for a story without a link", () => {
    expect(textOf({ url: undefined }).trimEnd()).toEndWith("1,415 points 5h");
  });
});
