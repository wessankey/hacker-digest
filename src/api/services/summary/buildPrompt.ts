import Handlebars from "handlebars";
import type { TCommentItem } from "../hackernews/types";
import { fitDiscussion, toPromptJson } from "./fitDiscussion";
import { prompt as promptSource } from "./prompt";

Handlebars.registerHelper({ json: toPromptJson });

/**
 * The prompt holding a story's title and discussion, and the IDs of the comments
 * in it: a large discussion doesn't fit whole.
 */
export function buildPrompt(title: string, comments: TCommentItem[]) {
  const sent = fitDiscussion(comments);
  const prompt = Handlebars.compile(promptSource)({
    storyTitle: title,
    comments: sent,
  });

  return { prompt, commentIds: sent.map(({ id }) => id) };
}
