"use client";

import { Story } from "@/api/services/hackernews/types";
import type { SummaryResult } from "@/api/requestCommentSummary";
import {
  MAX_AGE_DAYS,
  MIN_COMMENTS,
  type IneligibleReason,
} from "@/api/services/summary/rules";
import { CommentSummary } from "@/api/services/summary/schema";
import { useScreenSize } from "@/hooks/useScreenSize";
import { Tab, TabGroup, TabList, TabPanel, TabPanels } from "@headlessui/react";
import {
  CircleAlert,
  FileText,
  Lightbulb,
  MessageCircle,
  RefreshCcw,
  SquareArrowOutUpRight,
} from "lucide-react";
import { useRef, useState } from "react";
import { LoadingSkeleton } from "./LoadingSkeleton";
import { Modal } from "./Modal";
import { fetchCommentSummary } from "@/api/commentSummary";

export function BestStories({ stories }: { stories: Story[] }) {
  const [selectedStory, setSelectedStory] = useState<Story | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<SummaryResult | null>(null);
  const latestRequest = useRef(0);

  const handleSelectStory = async (story: Story) => {
    const request = ++latestRequest.current;
    setResult(null);
    setSelectedStory(story);
    setLoading(true);

    let response: SummaryResult = { status: "failed" };
    try {
      response = await fetchCommentSummary(story.id);
    } catch (error) {
      console.error("Error fetching summary:", error);
    }
    // The reader has since closed the modal or started another request.
    if (request !== latestRequest.current) return;
    setLoading(false);

    setResult(response);
  };

  const handleClose = () => {
    latestRequest.current++;
    setSelectedStory(null);
    setResult(null);
  };

  return (
    <div className="my-10 grid lg:grid-cols-4 gap-x-12 gap-y-4 lg:max-w-[1035px] md:grid-cols-2 md:max-w-[600px] max-w-full grid-cols-1">
      {stories.map((story) => {
        return (
          <StoryTile
            key={story.id}
            story={story}
            onSelect={handleSelectStory}
          />
        );
      })}

      {selectedStory && (
        <Modal isOpen={!!selectedStory} onClose={handleClose}>
          {(!result || result.status === "summary") && (
            <SummaryBody
              summary={result?.summary ?? null}
              isLoading={loading}
              selectedStory={selectedStory}
              handleClose={handleClose}
            />
          )}

          {result?.status === "ineligible" && (
            <IneligibleMessage reason={result.reason} onClose={handleClose} />
          )}

          {result?.status === "failed" && (
            <ErrorMessage
              onRetry={() => handleSelectStory(selectedStory)}
              onClose={handleClose}
            />
          )}
        </Modal>
      )}
    </div>
  );
}

function SummaryBody({
  summary,
  isLoading,
  selectedStory,
  handleClose,
}: {
  summary: CommentSummary | null;
  isLoading: boolean;
  selectedStory: Story;
  handleClose: () => void;
}) {
  return (
    <div className="flex flex-col items-start justify-between md:h-[31rem">
      <h3 className="text-2xl font-bold">{selectedStory.title}</h3>

      <div className="shrink grow w-full">
        <div className="flex gap-10 ">
          <a
            href={selectedStory.url}
            target="_blank"
            className="text-sm text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 dark:hover:text-indigo-500 pt-3 flex items-center gap-1"
          >
            <FileText className="w-4 h-4 inline-block" />
            <span>View original article</span>
            <SquareArrowOutUpRight className="w-3 h-3 inline-block" />
          </a>

          <a
            href={`https://news.ycombinator.com/item?id=${selectedStory.id}`}
            target="_blank"
            className="text-sm text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 dark:hover:text-indigo-500 pt-3 flex items-center gap-1"
          >
            <MessageCircle className="w-4 h-4 inline-block" />
            <span>View original discussion</span>
            <SquareArrowOutUpRight className="w-3 h-3 inline-block" />
          </a>
        </div>

        <SummaryDetail summary={summary} isLoading={isLoading} />
      </div>

      <div className="w-full shrink-0 border-t border-gray-300 dark:border-gray-700 mt-4">
        <button
          className="mt-5 dark:bg-indigo-600 bg-indigo-300 hover:bg-indigo-400  dark:hover:bg-indigo-700 dark:text-white text-gray-700 px-4 py-2 rounded-md font-bold"
          onClick={handleClose}
        >
          Close
        </button>
      </div>
    </div>
  );
}

const ineligibleMessages: Record<IneligibleReason, string> = {
  "too-old": `This story is more than ${MAX_AGE_DAYS} days old, so it can't be given a new summary.`,
  "too-few-comments": `This story has fewer than ${MIN_COMMENTS} comments, which is too few to summarize.`,
};

function IneligibleMessage({
  reason,
  onClose,
}: {
  reason: IneligibleReason;
  onClose: () => void;
}) {
  return (
    <div className="flex flex-col items-center h-full rounded-md p-4 mt-20">
      <h3 className="text-2xl font-bold">No Summary for This Story</h3>
      <p className="text-center mt-4">{ineligibleMessages[reason]}</p>
      <button
        className="mt-6 bg-gray-300 dark:bg-gray-700 dark:hover:bg-gray-600 hover:bg-gray-400 rounded-md px-4 py-2 font-bold transition-colors"
        onClick={onClose}
      >
        Close
      </button>
    </div>
  );
}

function ErrorMessage({
  onRetry,
  onClose,
}: {
  onRetry: () => void;
  onClose: () => void;
}) {
  return (
    <div className="flex flex-col items-center h-full rounded-md p-4 mt-20">
      <CircleAlert className="w-10 h-10 text-red-500" />
      <h3 className="text-2xl font-bold text-red-500 mt-4">
        Unable to Generate Summary
      </h3>
      <p className="text-center mt-4">
        We encountered an error while generating the summary. This might be due
        to temprary issues or high server load.
      </p>

      <div className="flex gap-4 mt-6">
        <button
          className="dark:bg-indigo-600 bg-indigo-300 hover:bg-indigo-400  dark:hover:bg-indigo-700 dark:text-white text-gray-700 px-4 py-2 rounded-md font-bold flex items-center gap-2"
          onClick={onRetry}
        >
          <RefreshCcw className="w-5 h-5" />
          <span>Try Again</span>
        </button>

        <button
          className="bg-gray-300 dark:bg-gray-700 dark:hover:bg-gray-600 hover:bg-gray-400 rounded-md px-4 py-2 font-bold transition-colors"
          onClick={onClose}
        >
          Close
        </button>
      </div>

      <p className="mt-4 text-sm dark:text-gray-400 text-gray-700">
        If the problem persists, please try again later.
      </p>
    </div>
  );
}

function StoryTile({
  story,
  onSelect,
}: {
  story: Story;
  onSelect: (story: Story) => void;
}) {
  return (
    <div
      className="h-28 md:w-64 lg:w-56 w-full rounded-md p-4 shrink-0 text-center hover:scale-105  shadow-lg hover:shadow-md transition-shadow duration-200 hover:cursor-pointer flex items-center justify-center dark:bg-indigo-700/50  bg-indigo-300/50 font-semibold"
      onClick={() => onSelect(story)}
    >
      <p className="blur-none line-clamp-2">{story.title}</p>
    </div>
  );
}

function SummaryDetail({
  summary,
  isLoading,
}: {
  summary: CommentSummary | null;
  isLoading: boolean;
}) {
  const screenSize = useScreenSize();

  if (screenSize === "xs" || screenSize === "sm") {
    return (
      <div>
        <Summary summary={summary} isLoading={isLoading} />
        <div className="border-b border-gray-300 mt-6" />

        <Disagreements summary={summary} isLoading={isLoading} />
        <div className="border-b border-gray-300 mt-6" />

        <KeyInsights summary={summary} isLoading={isLoading} />
      </div>
    );
  }

  return (
    <div className="pt-4 w-full">
      <div className="flex w-full justify-center h-full ">
        <div className="w-full">
          <TabGroup>
            <TabList className="flex gap-4 w-full border-t border-b py-3 border-gray-300 dark:border-gray-700">
              <SummaryDetailTab label="Summary" />
              <SummaryDetailTab label="Disagreements" />
              <SummaryDetailTab label="Key Insights" />
            </TabList>
            <TabPanels className="md:h-78 overflow-y-auto">
              <TabPanel key="name" className="rounded-xl px-3">
                <Summary summary={summary} isLoading={isLoading} />
              </TabPanel>

              <TabPanel key="disagreements" className="rounded-xl px-3">
                <Disagreements summary={summary} isLoading={isLoading} />
              </TabPanel>

              <TabPanel key="insights" className="rounded-xl px-3">
                <KeyInsights summary={summary} isLoading={isLoading} />
              </TabPanel>
            </TabPanels>
          </TabGroup>
        </div>
      </div>
    </div>
  );
}

function Summary({
  summary,
  isLoading,
}: {
  summary: CommentSummary | null;
  isLoading: boolean;
}) {
  const screenSize = useScreenSize();
  const isMobile = screenSize === "xs" || screenSize === "sm";

  return (
    <>
      {isLoading && !summary?.summary ? (
        <div className="mt-6">
          <LoadingSkeleton />
        </div>
      ) : (
        <div className="mt-6  md:mt-3">
          {isMobile && <p className="text-xl font-bold pb-3">Summary</p>}
          {summary?.summary?.map((paragraph, index) => (
            <p key={index} className="mb-4">
              {paragraph}
            </p>
          ))}
        </div>
      )}
    </>
  );
}

function Disagreements({
  summary,
  isLoading,
}: {
  summary: CommentSummary | null;
  isLoading: boolean;
}) {
  const screenSize = useScreenSize();
  const isMobile = screenSize === "xs" || screenSize === "sm";

  return (
    <>
      {isLoading && !summary?.disagreements ? (
        <div className="mt-6">
          <LoadingSkeleton />
        </div>
      ) : (
        <div className="mt-6 md:mt-3">
          {isMobile && <p className="text-xl font-bold pb-3">Disagreements</p>}
          {summary?.disagreements.length === 0 && (
            <p>No notable disagreements in this discussion.</p>
          )}
          {summary?.disagreements.map(({ question, sides }, index) => (
            <div key={index} className="mb-4">
              <p className="font-semibold">{question}</p>
              <ul className="list-disc pl-5 mt-2 space-y-2">
                {sides.map(({ argument }, sideIndex) => (
                  <li key={sideIndex}>{argument}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

function KeyInsights({
  summary,
  isLoading,
}: {
  summary: CommentSummary | null;
  isLoading: boolean;
}) {
  const screenSize = useScreenSize();
  const isMobile = screenSize === "xs" || screenSize === "sm";

  return (
    <>
      {isLoading && !summary?.keyInsights ? (
        <div className="mt-6">
          <LoadingSkeleton />
        </div>
      ) : (
        <div className="mt-6 md:mt-3">
          {isMobile && <p className="text-xl font-bold pb-3">Key Insights</p>}
          {summary?.keyInsights.length === 0 && (
            <p>No key insights for this discussion.</p>
          )}
          <ul className="list-none list-inside space-y-4">
            {summary?.keyInsights?.map(({ text, commentIds }, index) => (
              <li key={index} className="flex items-start gap-3">
                <Lightbulb className="w-5 h-5 text-amber-500 mt-1 shrink-0" />
                <div>
                  <span>{text}</span>
                  <div className="flex flex-wrap gap-x-3">
                    {commentIds.map((commentId, referenceIndex) => (
                      <a
                        key={commentId}
                        href={`https://news.ycombinator.com/item?id=${commentId}`}
                        target="_blank"
                        className="text-sm text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 dark:hover:text-indigo-500 pt-1 flex items-center gap-1"
                      >
                        <span>Comment {referenceIndex + 1}</span>
                        <SquareArrowOutUpRight className="w-3 h-3 inline-block" />
                      </a>
                    ))}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

function SummaryDetailTab({ label }: { label: string }) {
  return (
    <Tab
      key="name"
      className="rounded-full py-1 px-3 text-sm/6 font-semibold focus:outline-hidden data-focus:outline-1 dark:text-white dark:data-selected:bg-white/10 dark:data-selected:data-hover:bg-white/10 dark:data-hover:bg-white/5 dark:data-focus:outline-white data-selected:bg-indigo-500/30 data-selected:data-hover:bg-indigo-500/30 data-selected:text-indigo-900 data-hover:bg-indigo-500/20 hover:bg-indigo-500/10 data-focus:outline-indigo-500"
    >
      {label}
    </Tab>
  );
}
