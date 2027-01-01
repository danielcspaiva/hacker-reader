import type { HNItem, StoryWithComments } from "../hn/types";

/** The card fields of a saved thread, for a bookmark whose item can't be fetched. */
export function threadToItem(thread: StoryWithComments): HNItem {
  return {
    id: thread.id,
    type: "story",
    title: thread.title,
    url: thread.url,
    text: thread.text,
    by: thread.by,
    time: thread.time,
    score: thread.score,
    descendants: thread.descendants,
  };
}

interface BookmarkSources {
  isOnline: () => boolean;
  cachedItem: (id: number) => HNItem | undefined;
  fetchItem: (id: number) => Promise<HNItem | null>;
  savedThread: (id: number) => StoryWithComments | undefined;
  /** The card the list shows now, if any. */
  shownItem: (id: number) => HNItem | undefined;
}

/**
 * The Bookmarks list, in the order of `ids`. Online the item is fetched and the
 * saved thread only stands in for a failed request, since its score is older; a
 * bookmark without one keeps the card already on screen. One unavailable story
 * is left out; only when none resolves does this throw.
 */
export async function resolveBookmarkedStories(
  ids: readonly number[],
  { isOnline, cachedItem, fetchItem, savedThread, shownItem }: BookmarkSources
): Promise<HNItem[]> {
  const resolve = async (id: number): Promise<HNItem | null> => {
    const cached = cachedItem(id);
    if (cached) return cached;
    try {
      if (!isOnline()) throw new Error(`Bookmark ${id} is not saved offline`);
      return await fetchItem(id);
    } catch (error) {
      const thread = savedThread(id);
      if (thread) return threadToItem(thread);
      const shown = shownItem(id);
      if (!shown) throw error;
      return shown;
    }
  };

  const settled = await Promise.allSettled(ids.map(resolve));
  const stories = settled.flatMap((r) =>
    r.status === "fulfilled" && r.value ? [r.value] : []
  );
  const failed = settled.find((r) => r.status === "rejected");
  if (failed && stories.length === 0) throw failed.reason;
  return stories;
}
