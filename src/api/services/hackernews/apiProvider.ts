import { cleanCommentText } from "./cleanCommentText";
import {
  AlgoliaComment,
  AlgoliaItemSchema,
  BestStoriesSchema,
  HackerNewsProvider,
  Story,
  StorySchema,
  TCommentItem,
} from "./types";

export class HackerNewsAPIProvider implements HackerNewsProvider {
  private readonly baseUrl = "https://hacker-news.firebaseio.com/v0/";
  private readonly algoliaUrl = "https://hn.algolia.com/api/v1";

  async getBestStories(): Promise<Story[]> {
    const response = await fetch(`${this.baseUrl}/beststories.json`);
    const data = await response.json();
    const bestStoryIds = BestStoriesSchema.parse(data);

    const bestStories = await Promise.all(
      bestStoryIds.slice(0, 16).map(async (id) => {
        const response = await fetch(`${this.baseUrl}/item/${id}.json`);
        const data = await response.json();
        return StorySchema.parse(data);
      }),
    );

    return bestStories;
  }

  async getStory(id: number): Promise<Story | undefined> {
    const response = await fetch(`${this.baseUrl}/item/${id}.json`);
    if (!response.ok) {
      throw new Error(`Hacker News responded with ${response.status}`);
    }

    // An unknown ID is a successful response with a `null` body.
    const item = await response.json();
    if (item?.type !== "story" || item.dead || item.deleted) return undefined;

    // Items without comments omit `kids`.
    const story = StorySchema.safeParse(item);
    if (!story.success || story.data.kids.length === 0) return undefined;

    return story.data;
  }

  /**
   * Algolia returns the whole discussion in one request. It leaves out deleted
   * and dead comments along with every reply beneath them, and we accept that
   * gap. It can therefore count fewer comments than Hacker News does, so don't
   * compare counts from the two.
   */
  async getComments(story: Story): Promise<TCommentItem[]> {
    const response = await fetch(`${this.algoliaUrl}/items/${story.id}`);
    if (!response.ok) {
      throw new Error(`Algolia responded with ${response.status}`);
    }
    const { children } = AlgoliaItemSchema.parse(await response.json());

    // Top-level comments missing from `kids` go last.
    const rank = new Map(story.kids.map((id, index) => [id, index]));
    const rankOf = ({ id }: AlgoliaComment) => rank.get(id) ?? rank.size;
    const ranked = [...children].sort((a, b) => rankOf(a) - rankOf(b));

    return flatten(ranked, story.id, 0);
  }
}

function flatten(
  comments: AlgoliaComment[],
  parent: number,
  depth: number,
): TCommentItem[] {
  return comments.flatMap(({ id, author, text, children }) => {
    const replies = flatten(children, id, depth + 1);
    const cleanText = cleanCommentText(text ?? "");
    // A deleted, empty or removed comment is left out, but not the replies under
    // it. A moderator's removal shows only in the text: the author remains.
    if (!author || !cleanText || cleanText === "[flagged]") return replies;

    return [{ id, by: author, text: cleanText, parent, depth }, ...replies];
  });
}
