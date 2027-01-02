import type {
  CommentSummary,
  SentimentLabel,
  SummaryRecord,
} from "@/api/services/summary/schema";

export const commentSummary: CommentSummary = {
  summary: [
    "Commenters react to a website that lists every UUID, mostly with jokes. The running gag is that such a site is a handy place to look up your own identifiers and private keys, since all of them are in there.",
    "Alongside the jokes, one commenter shares their own reference notes on UUIDs for readers who want to learn more about the formats.",
  ],
  sentiment: {
    label: "positive",
    reason: "Commenters enjoy the joke and play along with it.",
  },
  keyInsights: [
    {
      text: "A site that lists every possible value invites the joke that it can be used to remember your own UUIDs or bitcoin private keys.",
      commentIds: [42342572, 42342590],
    },
    {
      text: "Reference notes on the different kinds of UUID are available for those who want the details.",
      commentIds: [42342595],
    },
  ],
  disagreements: [
    {
      question: "Does listing every key mean that yours has been leaked?",
      sides: [
        {
          name: "Leaked",
          argument:
            "Finding your own key on the site means your data has been exposed.",
          commentIds: [42342582],
        },
        {
          name: "Nothing to fear",
          argument:
            "Everyone's key is listed along with every other possible one, so there is nothing to worry about.",
          commentIds: [42342590],
        },
      ],
    },
  ],
  commentParaphrases: [
    {
      commentId: 42342572,
      paraphrase:
        "Will use the site to look up forgotten UUIDs, as they do for bitcoin private keys.",
    },
    {
      commentId: 42342582,
      paraphrase: "Jokes that their database must have been leaked.",
    },
    {
      commentId: 42342590,
      paraphrase: "Reassures them that everyone's data is in there too.",
    },
    {
      commentId: 42342595,
      paraphrase: "Shares their own reference notes on UUIDs.",
    },
  ],
};

/** As when the model leaves out the paraphrase of a comment it referenced. */
const missingParaphrase: CommentSummary = {
  ...commentSummary,
  commentParaphrases: commentSummary.commentParaphrases.filter(
    ({ commentId }) => commentId !== 42342590,
  ),
};

const onlyParagraphs: CommentSummary = {
  ...commentSummary,
  keyInsights: [],
  disagreements: [],
  commentParaphrases: [],
};

const saved = (
  content: CommentSummary,
  label: SentimentLabel,
  reason: string,
  createdAt: string,
  commentCount: number,
): SummaryRecord => ({
  content: { ...content, sentiment: { label, reason } },
  model: "google/gemini-4-neon",
  createdAt: new Date(createdAt),
  commentCount,
});

/**
 * The saved summaries of the mock stories, by story ID. They describe the one
 * mock discussion, which every mock story borrows. "Timemap.org" has none, so
 * opening it generates one.
 */
export const savedSummaries = new Map<number, SummaryRecord>([
  [
    42342382,
    saved(
      commentSummary,
      "positive",
      "Commenters enjoy the joke and play along with it.",
      "2024-12-06T21:00:00Z",
      341,
    ),
  ],
  [
    42367649,
    saved(
      missingParaphrase,
      "neutral",
      "Commenters trade jokes and reference notes without taking a side.",
      "2024-12-09T20:00:00Z",
      498,
    ),
  ],
  [
    42363727,
    saved(
      commentSummary,
      "negative",
      "Commenters worry that their own keys have been exposed.",
      "2024-12-09T12:00:00Z",
      447,
    ),
  ],
  [
    42378488,
    saved(
      onlyParagraphs,
      "positive",
      "Commenters are glad to see it and have little to add.",
      "2024-12-10T22:00:00Z",
      431,
    ),
  ],
  [
    42368604,
    saved(
      commentSummary,
      "negative",
      "Most commenters expect the keys on the site to be misused.",
      "2024-12-10T01:00:00Z",
      // More than Hacker News now counts, as when comments have been deleted.
      991,
    ),
  ],
]);
