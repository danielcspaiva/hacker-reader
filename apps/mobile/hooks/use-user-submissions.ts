import { infiniteQueryOptions, useInfiniteQuery } from "@tanstack/react-query";

import { getItems, hnKeys } from "@/lib/hn";

export const SUBMISSIONS_PAGE_SIZE = 50;

export function userSubmissionsOptions(submittedIds: number[] | undefined) {
  const ids = submittedIds ?? [];
  return infiniteQueryOptions({
    queryKey: hnKeys.submissions(submittedIds),
    queryFn: async ({ pageParam, signal }) => {
      const items = await getItems(
        ids.slice(pageParam, pageParam + SUBMISSIONS_PAGE_SIZE),
        signal
      );
      // HN returns bare {id, type} stubs for purged items; they have no time.
      return items.filter(
        (item) => !item.deleted && !item.dead && item.time !== undefined
      );
    },
    initialPageParam: 0,
    getNextPageParam: (_lastPage, _pages, lastOffset) => {
      const next = lastOffset + SUBMISSIONS_PAGE_SIZE;
      return next < ids.length ? next : undefined;
    },
    enabled: ids.length > 0,
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
  });
}

/**
 * A user's stories and comments, newest first, one page at a time: some users
 * have tens of thousands, and each one is its own request.
 */
export function useUserSubmissions(submittedIds: number[] | undefined) {
  return useInfiniteQuery(userSubmissionsOptions(submittedIds));
}
