"use client";

import { fetchCommentSummary } from "@/api/commentSummary";
import type { ListedStory, StoryList as TStoryList } from "@/api/listStories";
import type { SentimentLabel } from "@/api/services/summary/schema";
import { useLayoutEffect, useRef, useState } from "react";
import { StoryList, storyRowId } from "./StoryList";
import { StoryView, type SummaryState } from "./StoryView";

const announcements: Record<SummaryState["status"], string> = {
  loading: "Getting the summary.",
  ready: "The summary is ready.",
  error: "Couldn’t generate the summary.",
};

export function BestStories({ stories, listedAt }: TStoryList) {
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [summaryState, setSummaryState] = useState<SummaryState>({
    status: "loading",
  });
  // Of the summaries received since the list was loaded.
  const [newSentiments, setNewSentiments] = useState<
    ReadonlyMap<number, SentimentLabel>
  >(new Map());
  const latestRequest = useRef(0);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const listPosition = useRef<{ storyId: number; scrollY: number }>(null);

  const currentStories = stories.map((story) => ({
    ...story,
    sentiment: newSentiments.get(story.id) ?? story.sentiment,
  }));
  const selectedStory = currentStories.find(({ id }) => id === selectedId);

  const loadSummary = async (storyId: number) => {
    const request = ++latestRequest.current;
    setSummaryState({ status: "loading" });

    let summary;
    try {
      summary = await fetchCommentSummary(storyId);
    } catch (error) {
      console.error("Error fetching summary:", error);
    }
    // The story's row gets its tag even if the reader has left the story.
    if (summary) {
      const { label } = summary.content.sentiment;
      setNewSentiments((previous) => new Map(previous).set(storyId, label));
    }
    // The reader has since left the story or started another request.
    if (request !== latestRequest.current) return;

    setSummaryState(
      summary
        ? { status: "ready", summary, receivedAt: Date.now() }
        : { status: "error" },
    );
  };

  const handleSelect = ({ id }: ListedStory) => {
    listPosition.current = { storyId: id, scrollY: window.scrollY };
    setSelectedId(id);
    void loadSummary(id);
  };

  const handleRetry = (storyId: number) => {
    // The button is about to go, and would take the focus with it.
    headingRef.current?.focus({ preventScroll: true });
    void loadSummary(storyId);
  };

  const handleReturn = () => {
    latestRequest.current++;
    setSelectedId(null);
  };

  // Each view replaces the other, so move the focus and scroll position along.
  useLayoutEffect(() => {
    if (selectedId !== null) {
      window.scrollTo(0, 0);
      headingRef.current?.focus({ preventScroll: true });
    } else if (listPosition.current) {
      const { storyId, scrollY } = listPosition.current;
      window.scrollTo(0, scrollY);
      document
        .getElementById(storyRowId(storyId))
        ?.focus({ preventScroll: true });
    }
  }, [selectedId]);

  return (
    <>
      {selectedStory ? (
        <StoryView
          story={selectedStory}
          listedAt={listedAt}
          state={summaryState}
          headingRef={headingRef}
          onRetry={() => handleRetry(selectedStory.id)}
          onReturn={handleReturn}
        />
      ) : (
        <StoryList
          stories={currentStories}
          listedAt={listedAt}
          onSelect={handleSelect}
        />
      )}
      {/* Stays on the page, as a live region has to exist before it changes. */}
      <p role="status" className="sr-only">
        {selectedStory && announcements[summaryState.status]}
      </p>
    </>
  );
}
