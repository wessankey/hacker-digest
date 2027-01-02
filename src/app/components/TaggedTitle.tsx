import type { SentimentLabel } from "@/api/services/summary/schema";
import { capitalizeString } from "@/utils/string";
import { splitTitle } from "../summaryText";

const fills: Record<SentimentLabel, string> = {
  positive: "bg-positive",
  neutral: "bg-neutral",
  negative: "bg-negative",
};

type Size = "row" | "heading";

/** A story's title, with its sentiment tag held to the title's end. */
export function TaggedTitle({
  title,
  sentiment,
  size,
}: {
  title: string;
  sentiment?: SentimentLabel;
  size: Size;
}) {
  const { start, end } = splitTitle(title);

  return (
    <>
      {start}
      <span className="whitespace-nowrap [word-spacing:0.15em]">
        {end} <SentimentTag sentiment={sentiment} size={size} />
      </span>
    </>
  );
}

function SentimentTag({
  sentiment,
  size,
}: {
  sentiment?: SentimentLabel;
  size: Size;
}) {
  const heading =
    "align-[0.3em] text-[0.42em] tracking-[-0.04em] [word-spacing:0]";

  if (!sentiment) {
    return (
      <span
        className={`inline-block font-normal text-quiet ${size === "heading" ? heading : "text-[0.86em]"}`}
      >
        No summary
      </span>
    );
  }

  return (
    <span
      className={`inline-block rounded-[2px] px-[0.55em] leading-normal font-semibold text-tag-text ${fills[sentiment]} ${size === "heading" ? heading : "text-[0.84em] tracking-[-0.03em]"}`}
    >
      <span className="sr-only">Sentiment: </span>
      {capitalizeString(sentiment)}
    </span>
  );
}
