import Handlebars from "handlebars";
import type { TCommentItem } from "../hackernews/types";
import { fitDiscussion, toPromptJson } from "./fitDiscussion";
import { prompt as promptSource } from "./prompt";

Handlebars.registerHelper({ json: toPromptJson });

/**
 * The prompt asking the model to summarize a story's discussion, and how many
 * comments it holds: a large discussion doesn't fit whole.
 */
export function buildPrompt(title: string, comments: TCommentItem[]) {
  const sent = fitDiscussion(comments);
  const prompt = Handlebars.compile(promptSource)({
    storyTitle: title,
    comments: sent,
  });

  return { prompt, commentCount: sent.length };
}
