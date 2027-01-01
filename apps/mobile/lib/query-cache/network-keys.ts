import { hnKeys } from "../hn/read/keys";
import { DEFAULT_SEARCH_OPTIONS } from "../hn/read/search-params";

/**
 * Key roots of the queries that come from the network and can be downloaded
 * again. Everything else (bookmarks, votes, mutes, ...) lives on the device, so
 * Clear Cache must leave it alone.
 */
export const NETWORK_QUERY_ROOTS: readonly string[] = [
  hnKeys.allStories(),
  hnKeys.story(0),
  hnKeys.item(0),
  hnKeys.user(""),
  hnKeys.submissions([]),
  hnKeys.ogMetadata(""),
  hnKeys.search("", DEFAULT_SEARCH_OPTIONS),
  hnKeys.frontPage(""),
  hnKeys.commentStory(0),
  hnKeys.discussions(""),
].map(([root]) => root);

/** For `resetQueries({ predicate: isNetworkQuery })`. */
export function isNetworkQuery(query: {
  queryKey: readonly unknown[];
}): boolean {
  return NETWORK_QUERY_ROOTS.some((root) => root === query.queryKey[0]);
}
