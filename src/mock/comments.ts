import { TCommentItem } from "@/api/services/hackernews/types";

/** A discussion in reading order, as `getComments` returns it. */
export const mockComments: TCommentItem[] = [
  {
    by: "mpeg",
    id: 42342572,
    parent: 42342382,
    depth: 0,
    text: "Very useful! I'll refer to it when I forget my UUIDs, I use this site all the time to remember my bitcoin private key [0]\n\n[0]: https://privatekeys.pw/keys/bitcoin/1",
  },
  {
    by: "animal_spirits",
    id: 42342582,
    parent: 42342572,
    depth: 1,
    text: "Damn, looks like my db has been leaked",
  },
  {
    by: "mpeg",
    id: 42342590,
    parent: 42342582,
    depth: 2,
    text: "Don't worry, mine is in there too.",
  },
  {
    by: "swyx",
    id: 42342595,
    parent: 42342382,
    depth: 0,
    text: "my ref notes on UUID for those interested https://github.com/swyxio/brain/blob/master/R%20-%20Dev%20Notes/uuid%20list.md?plain=1",
  },
];
