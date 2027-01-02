import { headers } from "next/headers";
import { usageStore } from "../storage";
import { createSummaryLimits } from "./SummaryLimits";

export type { Admission, Reservation, SummaryLimits } from "./SummaryLimits";

export const summaryLimits = createSummaryLimits({
  store: usageStore,
  // Set by Vercel, which doesn't let clients choose its value.
  getIpHeader: async () => (await headers()).get("x-vercel-forwarded-for"),
  getSecret: () => process.env.VISITOR_ID_SECRET,
  now: () => new Date(),
});
