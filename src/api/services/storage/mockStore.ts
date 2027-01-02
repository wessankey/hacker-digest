import type { SummaryStore } from "./index";

/** Keeps nothing, so that mock mode needs no database. */
export const mockStore: SummaryStore = {
  getSummary: async () => undefined,
  claimStory: async () => "mock",
  isClaimed: async () => false,
  releaseClaim: async () => {},
  saveSummary: async () => true,
};
