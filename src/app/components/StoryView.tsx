import type { ListedStory } from "@/api/listStories";
import type { SummaryRecord } from "@/api/services/summary/schema";
import { longAge, timeAgo } from "@/utils/age";
import { siteOf } from "@/utils/site";
import { formatCount } from "@/utils/string";
import type { RefObject } from "react";
import {
  describeCoverage,
  numberComments,
  type NumberedComment,
} from "../summaryText";
import { TaggedTitle } from "./TaggedTitle";
import { ThemeSwitch } from "./ThemeSwitch";

/** `receivedAt`, in milliseconds, is what the summary's age is counted from. */
export type SummaryState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; summary: SummaryRecord; receivedAt: number };

const discussionUrl = (id: number) =>
  `https://news.ycombinator.com/item?id=${id}`;

const textButton =
  "min-h-11 font-mono text-[13px] tracking-[-0.04em] underline underline-offset-[5px] hover:decoration-hover hover:decoration-2";
const fullWidth = "wide:col-span-full";
const reasonColumn = "mt-4 wide:col-[1/span_4] wide:mt-7";
const summaryColumn = "mt-4 wide:col-[6/-1] wide:mt-[26px]";
const leadParagraph =
  "max-w-[62ch] text-[21px] leading-[1.36] tracking-[-0.01em] wide:text-[25px]";
const sectionHeading =
  "mb-[26px] font-dots text-[clamp(36px,5vw,64px)] leading-[0.95] font-black tracking-[-0.07em]";

export function StoryView({
  story,
  listedAt,
  state,
  headingRef,
  onRetry,
  onReturn,
}: {
  story: ListedStory;
  listedAt: number;
  state: SummaryState;
  headingRef: RefObject<HTMLHeadingElement | null>;
  onRetry: () => void;
  onReturn: () => void;
}) {
  const site = siteOf(story.url);

  return (
    <>
      <header className="flex min-h-[52px] flex-wrap items-center justify-between gap-x-2 px-5 py-1 wide:min-h-[62px] wide:px-8 wide:py-0">
        <button
          type="button"
          className="min-h-11 font-mono text-[17px] font-extrabold tracking-[-0.07em]"
          onClick={onReturn}
        >
          Hacker Digest
        </button>
        <div className="flex items-center gap-x-[2ch]">
          <ThemeSwitch />
          <button type="button" className={textButton} onClick={onReturn}>
            All stories
          </button>
        </div>
      </header>

      <main className="px-5 pt-1 pb-12 wrap-anywhere wide:grid wide:grid-cols-[repeat(12,minmax(0,1fr))] wide:gap-x-6 wide:px-8 wide:pt-2 wide:pb-16">
        <div className={fullWidth}>
          <h1
            ref={headingRef}
            tabIndex={-1}
            className="font-mono text-[clamp(28px,4.1vw,54px)] leading-[1.12] font-bold tracking-[-0.08em]"
          >
            <TaggedTitle
              title={story.title}
              sentiment={story.sentiment}
              size="heading"
            />
          </h1>
          <p className="mt-1 flex flex-wrap gap-x-[2ch] font-mono text-[13px] leading-[32px] tracking-[-0.04em] text-quiet">
            {site && <FactLink href={story.url!}>{site}</FactLink>}{" "}
            <FactLink href={discussionUrl(story.id)}>
              {formatCount(story.descendants, "comment")}
            </FactLink>{" "}
            <span>{formatCount(story.score, "point")}</span>{" "}
            <span>{longAge(listedAt - story.time * 1000)} old</span>
          </p>
        </div>

        {state.status === "loading" && <Loading />}
        {state.status === "error" && <LoadingError onRetry={onRetry} />}
        {state.status === "ready" && (
          <SummaryDetail
            {...state.summary}
            age={state.receivedAt - state.summary.createdAt.getTime()}
            totalComments={story.descendants}
          />
        )}
      </main>
    </>
  );
}

function FactLink({
  href,
  children,
}: {
  href: string;
  children: React.ReactNode;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener"
      className="text-text underline underline-offset-[5px] hover:decoration-hover hover:decoration-2"
    >
      {children}
    </a>
  );
}

function Loading() {
  return (
    <>
      <p className={`text-quiet ${reasonColumn}`}>
        Getting the summary. A new one can take a few minutes to write.
      </p>
      <div
        aria-hidden="true"
        className={`max-w-[62ch] motion-safe:animate-pulse ${summaryColumn}`}
      >
        {["w-full", "w-[92%]", "w-[97%]", "w-[88%]", "w-3/5"].map((width) => (
          <div
            key={width}
            className={`h-[34px] border-b-2 border-dotted border-rule ${width}`}
          />
        ))}
      </div>
    </>
  );
}

function LoadingError({ onRetry }: { onRetry: () => void }) {
  return (
    <div className={summaryColumn}>
      <p className={leadParagraph}>Couldn’t generate the summary.</p>
      <p className="mt-4 max-w-[62ch]">
        The problem may be temporary. The discussion is still on Hacker News.
      </p>
      <button
        type="button"
        className={`mt-2 font-bold ${textButton}`}
        onClick={onRetry}
      >
        Try again
      </button>
    </div>
  );
}

function SummaryDetail({
  content,
  model,
  commentCount,
  age,
  totalComments,
}: SummaryRecord & { age: number; totalComments: number }) {
  const { keyInsights, disagreements } = numberComments(content);

  return (
    <>
      <p className={reasonColumn}>{content.sentiment.reason}</p>
      <section className={summaryColumn}>
        <h2 className="sr-only">Summary</h2>
        {content.summary.map((paragraph, index) => (
          <p
            key={index}
            className={index === 0 ? leadParagraph : "mt-4 max-w-[62ch]"}
          >
            {paragraph}
          </p>
        ))}
      </section>

      <section className={`mt-14 wide:mt-18 ${fullWidth}`}>
        <h2 className={sectionHeading}>Key insights</h2>
        {keyInsights.length === 0 && (
          <Nothing>No key insights for this discussion.</Nothing>
        )}
        <ul>
          {keyInsights.map(({ text, comments }, index) => (
            <li
              key={index}
              className="border-t-2 border-dotted border-rule py-[22px] wide:grid wide:grid-cols-[repeat(12,minmax(0,1fr))] wide:gap-x-6 wide:gap-y-2"
            >
              <p className="mb-1.5 text-[19px] leading-[1.42] wide:col-[1/span_6] wide:mb-0 wide:text-[21px]">
                {text}
              </p>
              <Comments
                comments={comments}
                className="wide:col-[8/-1] wide:-mt-1.5"
              />
            </li>
          ))}
        </ul>
      </section>

      <section className={`mt-14 wide:mt-18 ${fullWidth}`}>
        <h2 className={sectionHeading}>Disagreements</h2>
        {disagreements.length === 0 && (
          <Nothing>No notable disagreements in this discussion.</Nothing>
        )}
        {disagreements.map(({ question, sides }, index) => (
          <article key={index} className="not-first-of-type:mt-14">
            <h3 className="max-w-[30ch] font-dots text-[clamp(26px,2.7vw,34px)] leading-[1.12] font-black tracking-[-0.06em] text-balance">
              {question}
            </h3>
            <div className="mt-5 grid gap-x-10 gap-y-6 wide:grid-cols-2">
              {sides.map(({ name, argument, comments }, sideIndex) => (
                <section
                  key={sideIndex}
                  className="border-t-2 border-dotted border-rule pt-3.5"
                >
                  <h4 className="mb-1.5 font-mono text-[17px] font-bold tracking-[-0.06em]">
                    {name}
                  </h4>
                  <p className="mb-2.5 max-w-[52ch]">{argument}</p>
                  <Comments comments={comments} />
                </section>
              ))}
            </div>
          </article>
        ))}
      </section>

      <footer
        className={`mt-18 font-mono text-[13px] tracking-[-0.04em] text-quiet ${fullWidth}`}
      >
        Summarized {timeAgo(age)} by {model}. Covers{" "}
        {describeCoverage(commentCount, totalComments)}.
      </footer>
    </>
  );
}

function Nothing({ children }: { children: React.ReactNode }) {
  return (
    <p className="border-t-2 border-dotted border-rule pt-[22px] text-quiet">
      {children}
    </p>
  );
}

function Comments({
  comments,
  className,
}: {
  comments: NumberedComment[];
  className?: string;
}) {
  return (
    <ul className={className}>
      {comments.map(({ id, number, paraphrase }) => (
        <li key={number}>
          <a
            href={discussionUrl(id)}
            target="_blank"
            rel="noopener"
            className="group grid min-h-[46px] grid-cols-[50px_1fr] items-center py-1 text-[16px] leading-[1.35]"
          >
            <span className="font-dots text-[34px] leading-none font-black tracking-[-0.1em]">
              {number}
            </span>{" "}
            <span className="decoration-hover decoration-2 underline-offset-4 group-hover:underline">
              {paraphrase ?? "Read this comment on Hacker News"}
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}
