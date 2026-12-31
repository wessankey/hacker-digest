import Handlebars from "handlebars";
import type { TCommentItem } from "../hackernews/types";
import { fitDiscussion, toPromptJson } from "./fitDiscussion";
import { prompt as promptSource } from "./prompt";

Handlebars.registerHelper({ json: toPromptJson });

/** The prompt asking the model to summarize a story's discussion. */
export function buildPrompt(title: string, comments: TCommentItem[]): string {
  return Handlebars.compile(promptSource)({
    storyTitle: title,
    comments: fitDiscussion(comments),
  });
}
