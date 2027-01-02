import type { ListedStory } from "@/api/listStories";
import { shortAge } from "@/utils/age";
import { siteOf } from "@/utils/site";
import { formatCount } from "@/utils/string";
import { TaggedTitle } from "./TaggedTitle";
import { ThemeSwitch } from "./ThemeSwitch";

export const storyRowId = (storyId: number) => `story-${storyId}`;

export function StoryList({
  stories,
  listedAt,
  onSelect,
}: {
  stories: ListedStory[];
  listedAt: number;
  onSelect: (story: ListedStory) => void;
}) {
  return (
    <main className="px-5 pb-10 wide:grid wide:grid-cols-[264px_minmax(0,1fr)] wide:gap-x-[clamp(72px,8.5vw,124px)] wide:px-8 wide:pb-14">
      <header className="grid grid-cols-[auto_1fr] items-center gap-x-2 pt-1 wide:sticky wide:top-0 wide:block wide:self-start wide:pt-5">
        <p className="flex min-h-11 items-center font-mono text-[17px] font-extrabold tracking-[-0.07em] whitespace-nowrap wide:-mt-[3px]">
          Hacker Digest
        </p>
        <h1 className="-ml-[0.04em] font-dots text-[clamp(20px,10.6vw-11px,32px)] leading-none font-black tracking-[-0.09em] whitespace-nowrap max-wide:justify-self-end wide:mt-1.5 wide:text-[42px] wide:tracking-[-0.08em]">
          Best stories
        </h1>
        <ThemeSwitch className="col-start-2 wide:mt-2 max-wide:justify-self-end" />
      </header>

      <ol className="pt-2.5 wide:pt-5">
        {stories.map((story, index) => (
          <li
            key={story.id}
            className="border-t-2 border-dotted border-rule first:border-t-0"
          >
            <StoryRow
              story={story}
              rank={index + 1}
              age={listedAt - story.time * 1000}
              onSelect={() => onSelect(story)}
            />
          </li>
        ))}
      </ol>
    </main>
  );
}

function StoryRow({
  story,
  rank,
  age,
  onSelect,
}: {
  story: ListedStory;
  rank: number;
  age: number;
  onSelect: () => void;
}) {
  const site = siteOf(story.url);

  return (
    <button
      type="button"
      id={storyRowId(story.id)}
      className="group grid w-full grid-cols-[2ch_minmax(0,1fr)] gap-x-4 pt-[9px] pb-2.5 text-left text-[15px] leading-[21px] wrap-anywhere"
      onClick={onSelect}
    >
      <span
        aria-hidden="true"
        className="text-right font-mono font-bold tracking-[-0.045em]"
      >
        {rank}
      </span>
      <span className="font-mono font-semibold tracking-[-0.045em] decoration-hover decoration-2 underline-offset-4 group-hover:underline">
        <TaggedTitle
          title={story.title}
          sentiment={story.sentiment}
          size="row"
        />
      </span>{" "}
      <span className="col-start-2 flex flex-wrap gap-x-[1.5ch] font-mono text-[12px] leading-[17px] tracking-[-0.04em] text-quiet">
        <span className="font-semibold">
          {formatCount(story.descendants, "comment")}
        </span>{" "}
        <span>{formatCount(story.score, "point")}</span>{" "}
        <span>{shortAge(age)}</span> {site && <span>{site}</span>}
      </span>
    </button>
  );
}
