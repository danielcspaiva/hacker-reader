import { STORY_CATEGORIES } from "../hn/constants";
import { hnKeys } from "../hn/read/keys";

/**
 * What the on-disk React Query cache keeps. Pure (no React Native imports) so
 * node tests can pin it; `persister.ts` wires it into the app.
 */

/**
 * The whole saved cache is dropped on restore when the app last wrote it longer
 * ago than this. Also the saved queries' gcTime, so it must stay under the
 * 2^31 ms timer limit.
 */
export const PERSIST_MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000;

/**
 * Identifies the saved data's shape, and survives app updates so they keep the
 * offline copies. Bump it with any change to `StoryWithComments` or `HNItem`.
 */
export const PERSIST_BUSTER = "schema-1";

/** Feed pages kept per category; older pages reload on scroll. */
export const MAX_PERSISTED_FEED_PAGES = 2;

/** Stories kept besides the bookmarked ones, opened ones first. */
export const MAX_PERSISTED_RECENT_STORIES = 20;

/** Stay well under Android AsyncStorage's 6MB total. */
export const MAX_PERSISTED_CACHE_CHARS = 4 * 1024 * 1024;

// The `story` key's prefix, taken from the factory so a key change can't
// silently stop persisting it.
const STORIES_ROOT = hnKeys.allStories()[0];
const STORY_ROOT = hnKeys.story(0)[0];

export interface PersistableQuery {
  queryKey: readonly unknown[];
  state: { dataUpdatedAt: number };
}

/**
 * Ids of the stories whose threads are saved, most worth keeping first:
 * bookmarks (newest first), then up to `limit` others, the ones last opened
 * before the ones only prefetched by scrolling past. While the bookmark ids
 * haven't loaded, any thread may be a bookmark, so every one is kept.
 */
export function rankPersistedStoryIds({
  cached,
  read = [],
  bookmarkedIds,
  limit = MAX_PERSISTED_RECENT_STORIES,
}: {
  cached: readonly { id: number; dataUpdatedAt: number }[];
  read?: readonly { id: number; readAt: number }[];
  /** Newest first; undefined until loaded. */
  bookmarkedIds: readonly number[] | undefined;
  limit?: number;
}): number[] {
  const cachedIds = new Set(cached.map((q) => q.id));
  const bookmarks = new Set(bookmarkedIds?.filter((id) => cachedIds.has(id)));
  const opened = [...read]
    .sort((a, b) => b.readAt - a.readAt)
    .map((entry) => entry.id)
    .filter((id) => cachedIds.has(id));
  const fetched = [...cached]
    .sort((a, b) => b.dataUpdatedAt - a.dataUpdatedAt)
    .map((q) => q.id);
  const others = [...new Set([...opened, ...fetched])].filter(
    (id) => !bookmarks.has(id)
  );
  return [...bookmarks, ...(bookmarkedIds ? others.slice(0, limit) : others)];
}

function isStoryKey(key: readonly unknown[]): key is ["story", number] {
  return key.length === 2 && key[0] === STORY_ROOT && Number.isInteger(key[1]);
}

// Not `status`: a failed refetch turns it into "error" and keeps the data.
function hasData(query: PersistableQuery): boolean {
  return query.state.dataUpdatedAt > 0;
}

function isFeedKey(key: readonly unknown[]): boolean {
  return (
    key.length === 2 &&
    key[0] === STORIES_ROOT &&
    STORY_CATEGORIES.some((category) => category === key[1])
  );
}

/** The `story` queries holding a thread, as (id, freshness) for the ranking above. */
export function storyQueryEntries(
  queries: readonly PersistableQuery[]
): { id: number; dataUpdatedAt: number }[] {
  return queries.flatMap((q) =>
    isStoryKey(q.queryKey) && hasData(q)
      ? [{ id: q.queryKey[1], dataUpdatedAt: q.state.dataUpdatedAt }]
      : []
  );
}

/**
 * Only loaded feed lists and the chosen story threads are saved. The local
 * stores (bookmarks, votes, read, mutes, ...) are cheap to re-read; auth,
 * search, previews, item lookups and everything else reload on demand.
 */
export function shouldPersistQuery(
  query: PersistableQuery,
  persistedStoryIds: ReadonlySet<number>
): boolean {
  if (!hasData(query)) return false;
  const key = query.queryKey;
  if (isFeedKey(key)) return true;
  return isStoryKey(key) && persistedStoryIds.has(key[1]);
}

interface InfiniteLike {
  pages?: readonly object[];
  pageParams?: readonly number[];
}

/**
 * Keeps the first pages of an infinite query and passes any other data through
 * (`dehydrateOptions.serializeData`, which sees every query's data).
 */
export function trimPersistedData<T extends InfiniteLike>(
  data: T,
  maxPages: number = MAX_PERSISTED_FEED_PAGES
): T {
  const { pages, pageParams } = data;
  if (!Array.isArray(pages) || pages.length <= maxPages) return data;
  return {
    ...data,
    pages: pages.slice(0, maxPages),
    pageParams: pageParams?.slice(0, maxPages),
  };
}

export class PersistedCacheTooLargeError extends Error {
  readonly chars: number;
  constructor(chars: number, maxChars: number) {
    super(`Query cache is ${chars} chars, over the ${maxChars} limit`);
    this.name = "PersistedCacheTooLargeError";
    this.chars = chars;
  }
}

/** JSON for the disk write; throws instead of returning an oversized payload. */
export function serializeWithinLimit<T>(
  value: T,
  maxChars: number = MAX_PERSISTED_CACHE_CHARS
): string {
  const serialized = JSON.stringify(value);
  if (serialized.length > maxChars) {
    throw new PersistedCacheTooLargeError(serialized.length, maxChars);
  }
  return serialized;
}

/** The parts of a persisted client the functions below look at. */
export interface PersistedClientLike {
  clientState: {
    queries: readonly {
      queryKey: readonly unknown[];
      state: { status: string; dataUpdatedAt: number };
    }[];
  };
}

/**
 * A query whose last refetch failed is saved as the success it was before, so
 * the next launch shows its data instead of an error. Its age and invalidation
 * stay, so it still refetches.
 */
export function keepStaleDataOfFailedRefetches<T extends PersistedClientLike>(
  client: T
): T {
  return {
    ...client,
    clientState: {
      ...client.clientState,
      queries: client.clientState.queries.map((query) =>
        query.state.status === "error"
          ? {
              ...query,
              state: {
                ...query.state,
                status: "success",
                error: null,
                fetchFailureCount: 0,
                fetchFailureReason: null,
              },
            }
          : query
      ),
    },
  };
}

/**
 * JSON for the disk write. When it is over budget, story threads are dropped
 * until it fits, the last of `keepFirst` first, so one huge thread never stops
 * the feeds from being saved. Throws only when the feeds alone are over budget.
 */
export function fitWithinLimit<T extends PersistedClientLike>(
  client: T,
  keepFirst: readonly number[],
  maxChars: number = MAX_PERSISTED_CACHE_CHARS
): string {
  const serialized = JSON.stringify(client);
  if (serialized.length <= maxChars) return serialized;

  const rank = new Map(keepFirst.map((id, index) => [id, index]));
  const stories = client.clientState.queries
    .flatMap((query) =>
      isStoryKey(query.queryKey)
        ? [{ query, rank: rank.get(query.queryKey[1]) ?? keepFirst.length }]
        : []
    )
    .sort((a, b) => b.rank - a.rank);
  // Sized one by one: stringifying the whole client per dropped thread would
  // block the JS thread for seconds on a large cache.
  let chars = serialized.length;
  const dropped = new Set<(typeof stories)[number]["query"]>();
  for (const { query } of stories) {
    if (chars <= maxChars) break;
    dropped.add(query);
    chars -= JSON.stringify(query).length + 1;
  }
  if (chars > maxChars) throw new PersistedCacheTooLargeError(chars, maxChars);
  return JSON.stringify({
    ...client,
    clientState: {
      ...client.clientState,
      queries: client.clientState.queries.filter((q) => !dropped.has(q)),
    },
  });
}
