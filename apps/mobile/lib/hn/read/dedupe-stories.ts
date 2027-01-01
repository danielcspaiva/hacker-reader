import type { HNItem } from "../types";

/**
 * Each feed page is cut from a fresh id list, so a story whose rank moved
 * between page loads is on two pages. Keeps its first position and the latest
 * copy of its data.
 */
export function dedupeStories(stories: readonly HNItem[]): HNItem[] {
  return [...new Map(stories.map((story) => [story.id, story])).values()];
}
