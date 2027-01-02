// The sentiment tag must stay on the line of the title's end. A word longer than
// this may not fit next to the tag on the narrowest screens, so it has to be able
// to break.
const LONGEST_UNBROKEN_WORD = 11;
const LENGTH_KEPT_WITH_TAG = 3;

/** Splits a title so that `end` can be kept on one line with the sentiment tag. */
export function splitTitle(title: string) {
  const words = title.trim().split(/\s+/);
  const lastWord = Array.from(words.pop() ?? "");
  const before = words.map((word) => `${word} `).join("");
  if (lastWord.length <= LONGEST_UNBROKEN_WORD) {
    return { start: before, end: lastWord.join("") };
  }
  return {
    start: before + lastWord.slice(0, -LENGTH_KEPT_WITH_TAG).join(""),
    end: lastWord.slice(-LENGTH_KEPT_WITH_TAG).join(""),
  };
}
