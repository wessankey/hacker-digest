import { listStories } from "@/api/listStories";
import { createProvider } from "@/api/services/hackernews";
import { createSummaryService } from "@/api/services/summary";
import { BestStories } from "./components/BestStories";

// The AI call has to give up first: see GENERATION_TIMEOUT_MS in
// src/api/services/summary/SummaryService.ts.
export const maxDuration = 300;
export const dynamic = "force-dynamic";

export default async function Home() {
  const { stories, listedAt } = await listStories({
    provider: createProvider(),
    summaryService: createSummaryService(),
  });

  return <BestStories stories={stories} listedAt={listedAt} />;
}
