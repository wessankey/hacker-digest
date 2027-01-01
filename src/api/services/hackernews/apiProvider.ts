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

const ITEM_TIMEOUT_MS = 5000;
// Longer than for one item: this response holds the whole discussion.
const DISCUSSION_TIMEOUT_MS = 20_000;

export class HackerNewsAPIProvider implements HackerNewsProvider {
  private readonly baseUrl = "https://hacker-news.firebaseio.com/v0/";
  private readonly algoliaUrl = "https://hn.algolia.com/api/v1";

  async getBestStories(): Promise<Story[]> {
    const response = await fetch(`${this.baseUrl}/beststories.json`);
    const data = await response.json();
    const bestStoryIds = BestStoriesSchema.parse(data);

    const bestStories = await Promise.all(
      bestStoryIds.slice(0, 16).map((id) =>
        this.fetchStory(id).catch((error) => {
          console.error(`Error fetching story ${id}:`, error);
          return undefined;
        }),
      ),
    );

    // An empty home page would hide that every request failed.
    if (bestStories.length > 0 && bestStories.every((story) => !story)) {
      throw new Error("Could not load any story from Hacker News");
    }

    return bestStories.filter(
      (story): story is Story => !!story && story.kids.length > 0,
    );
  }

  private async fetchStory(id: number): Promise<Story> {
    return StorySchema.parse(await this.fetchItem(id));
  }

  private async fetchItem(id: number) {
    // The signal also aborts a body that stalls partway.
    const response = await fetch(`${this.baseUrl}/item/${id}.json`, {
      signal: AbortSignal.timeout(ITEM_TIMEOUT_MS),
    });
    if (!response.ok) {
      throw new Error(`Hacker News responded with ${response.status}`);
    }

    return response.json();
  }

  async getStory(id: number): Promise<Story | undefined> {
    // An unknown ID is a successful response with a `null` body.
    const item = await this.fetchItem(id);
    if (item?.type !== "story" || item.dead || item.deleted) return undefined;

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
    // The signal also aborts a body that stalls partway.
    const response = await fetch(`${this.algoliaUrl}/items/${story.id}`, {
      signal: AbortSignal.timeout(DISCUSSION_TIMEOUT_MS),
    });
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
