import type { UnavailableReason } from "@/api/services/summary/schema";
import { Hourglass } from "lucide-react";

const messages: Record<Exclude<UnavailableReason, "failure">, string> = {
  "daily-cap":
    "Hacker Digest has reached its spending limit for now. New summaries resume after midnight UTC at the latest.",
  "visitor-limit":
    "You have reached your limit of 5 new summaries for today. You can get more after midnight UTC.",
  "monthly-budget":
    "Hacker Digest has used its AI budget for this month. New summaries resume when the budget resets next month.",
};

export function LimitMessage({
  reason,
  onClose,
}: {
  reason: keyof typeof messages;
  onClose: () => void;
}) {
  return (
    <div className="flex flex-col items-center h-full rounded-md p-4 mt-20">
      <Hourglass className="w-10 h-10 text-amber-500" />
      <h3 className="text-2xl font-bold mt-4">New Summaries Are Paused</h3>
      <p className="text-center mt-4">{messages[reason]}</p>
      <p className="text-center mt-4">
        Stories that already have a saved summary still open.
      </p>

      <button
        className="mt-6 bg-gray-300 dark:bg-gray-700 dark:hover:bg-gray-600 hover:bg-gray-400 rounded-md px-4 py-2 font-bold transition-colors"
        onClick={onClose}
      >
        Close
      </button>
    </div>
  );
}
