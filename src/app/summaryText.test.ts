import { describe, expect, test } from "bun:test";
import { describeCoverage, numberComments, splitTitle } from "./summaryText";

describe("numberComments", () => {
  test("numbers references down the whole page, with their paraphrases", () => {
    const numbered = numberComments({
      summary: ["A paragraph."],
      sentiment: { label: "neutral", reason: "Balanced." },
      keyInsights: [
        { text: "First.", commentIds: [11, 12] },
        { text: "Second.", commentIds: [13] },
      ],
      disagreements: [
        {
          question: "Which?",
          sides: [
            { name: "This", argument: "This one.", commentIds: [11] },
            { name: "That", argument: "That one.", commentIds: [14] },
          ],
        },
      ],
      commentParaphrases: [
        { commentId: 11, paraphrase: "Eleven." },
        { commentId: 12, paraphrase: "Twelve." },
        { commentId: 14, paraphrase: " " },
      ],
    });

    expect(numbered).toEqual({
      keyInsights: [
        {
          text: "First.",
          comments: [
            { id: 11, number: 1, paraphrase: "Eleven." },
            { id: 12, number: 2, paraphrase: "Twelve." },
          ],
        },
        {
          text: "Second.",
          comments: [{ id: 13, number: 3, paraphrase: undefined }],
        },
      ],
      disagreements: [
        {
          question: "Which?",
          sides: [
            {
              name: "This",
              argument: "This one.",
              comments: [{ id: 11, number: 4, paraphrase: "Eleven." }],
            },
            {
              name: "That",
              argument: "That one.",
              comments: [{ id: 14, number: 5, paraphrase: undefined }],
            },
          ],
        },
      ],
    });
  });
});

describe("describeCoverage", () => {
  test.each([
    [498, 525, "498 of 525 comments"],
    [1200, 1530, "1,200 of 1,530 comments"],
    [1, 1, "1 of 1 comment"],
    [530, 525, "530 comments"],
  ])("describes %d covered of %d", (covered, total, text) => {
    expect(describeCoverage(covered, total)).toBe(text);
  });
});

describe("splitTitle", () => {
  test.each([
    ["Sora is here", "Sora is ", "here"],
    ["Sora", "", "Sora"],
    ["On internationalization", "On internationalizat", "ion"],
  ])("splits %p", (title, start, end) => {
    expect(splitTitle(title)).toEqual({ start, end });
  });
});
