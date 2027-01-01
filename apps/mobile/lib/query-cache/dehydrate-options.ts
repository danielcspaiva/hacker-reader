import type { Query, QueryClient } from "@tanstack/react-query";
import type { PersistedClient } from "@tanstack/react-query-persist-client";

import type { ReadStoryEntry } from "../hn/read-state";
import { hnKeys } from "../hn/read/keys";
import {
  fitWithinLimit,
  keepStaleDataOfFailedRefetches,
  rankPersistedStoryIds,
  shouldPersistQuery,
  storyQueryEntries,
  trimPersistedData,
} from "./persist-policy";

// The serializer only gets the dehydrated client, so the latest pass leaves the
// order in which its story threads are worth keeping.
let latestRanking: readonly number[] = [];

/** `persistOptions.dehydrateOptions`, driven by the policy and the live cache. */
export function createDehydrateOptions(queryClient: QueryClient) {
  // `shouldDehydrateQuery` runs once per cached query in one synchronous
  // dehydrate pass: pick the saved stories once per pass, not per query.
  let storyIds: Set<number> | null = null;
  const persistedStoryIds = () => {
    if (!storyIds) {
      latestRanking = rankPersistedStoryIds({
        cached: storyQueryEntries(queryClient.getQueryCache().getAll()),
        read: queryClient.getQueryData<ReadStoryEntry[]>(hnKeys.readStories()),
        bookmarkedIds: queryClient.getQueryData<number[]>(hnKeys.bookmarks()),
      });
      storyIds = new Set(latestRanking);
      void Promise.resolve().then(() => {
        storyIds = null;
      });
    }
    return storyIds;
  };
  return {
    shouldDehydrateQuery: (query: Query) =>
      shouldPersistQuery(query, persistedStoryIds()),
    // A comment being posted must never reach the disk, nor be sent by a later launch.
    shouldDehydrateMutation: () => false,
    serializeData: trimPersistedData,
  };
}

/** JSON for the disk write. Throws when even the feeds are over the budget. */
export function serializePersistedClient(client: PersistedClient): string {
  return fitWithinLimit(keepStaleDataOfFailedRefetches(client), latestRanking);
}
