import { CommentSummary } from "@/api/services/summary/schema";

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
