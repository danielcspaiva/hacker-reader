import {
  onlineManager,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import { prefetchStory } from "@/hooks/use-story";
import { hapticImpact, Haptics } from "@/lib/haptics";
import { getItem, hnKeys, type HNItem, type StoryWithComments } from "@/lib/hn";
import {
  addBookmark,
  getBookmarkIds,
  removeBookmark,
} from "@/lib/hn/local/bookmarks";
import { reportError } from "@/lib/observability/report-error";
import { resolveBookmarkedStories } from "@/lib/query-cache/bookmarked-stories";
import { localQueryOptions } from "@/lib/query-cache/local-query";
import { syncBookmarksWidget } from "@/lib/widgets/sync";

async function readBookmarkIds(): Promise<number[]> {
  try {
    return await getBookmarkIds();
  } catch (error) {
    reportError(error, { operation: "getBookmarkIds" });
    throw error;
  }
}

const bookmarkIdsOptions = {
  queryKey: hnKeys.bookmarks(),
  queryFn: readBookmarkIds,
  staleTime: 0, // Always fresh - we want to see updates immediately
  ...localQueryOptions,
} as const;

/**
 * Hook to get all bookmarked story IDs
 */
export function useBookmarkIds() {
  return useQuery<number[], Error>(bookmarkIdsOptions);
}

/**
 * Hook to get all bookmarked stories with full data. Offline the cards come
 * from the saved threads; an error means there are bookmarks but none resolved.
 */
export function useBookmarks() {
  const queryClient = useQueryClient();

  return useQuery<HNItem[], Error>({
    queryKey: hnKeys.bookmarkedStories(),
    queryFn: async ({ signal }) => {
      const ids = await readBookmarkIds();
      return resolveBookmarkedStories(ids, {
        isOnline: () => onlineManager.isOnline(),
        cachedItem: (id) => queryClient.getQueryData<HNItem>(hnKeys.item(id)),
        fetchItem: async (id) => {
          const item = await getItem(id, signal);
          if (item) queryClient.setQueryData(hnKeys.item(id), item);
          return item;
        },
        savedThread: (id) =>
          queryClient.getQueryData<StoryWithComments>(hnKeys.story(id)),
        shownItem: (id) =>
          queryClient
            .getQueryData<HNItem[]>(hnKeys.bookmarkedStories())
            ?.find((story) => story.id === id),
      });
    },
    staleTime: 0, // Always fresh
    ...localQueryOptions,
    // Off by default with networkMode "always"; fills in what offline left out.
    refetchOnReconnect: true,
  });
}

/**
 * Whether a story is bookmarked, derived from the shared bookmark-id list.
 */
export function useIsBookmarked(storyId: number) {
  return useQuery<number[], Error, boolean>({
    ...bookmarkIdsOptions,
    select: (ids) => ids.includes(storyId),
  });
}

/**
 * Hook to add/remove bookmarks with optimistic updates
 */
export function useBookmarkMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ storyId, add }: { storyId: number; add: boolean }) => {
      if (add) {
        await addBookmark(storyId);
      } else {
        await removeBookmark(storyId);
      }
    },
    onMutate: async ({ storyId, add }) => {
      // Haptic feedback for instant user feedback
      hapticImpact(Haptics.ImpactFeedbackStyle.Medium);

      await queryClient.cancelQueries({ queryKey: hnKeys.bookmarks() });
      const previousIds = queryClient.getQueryData<number[]>(
        hnKeys.bookmarks()
      );

      queryClient.setQueryData<number[]>(hnKeys.bookmarks(), (old = []) =>
        add ? [storyId, ...old] : old.filter((id) => id !== storyId)
      );

      return { previousIds };
    },
    onError: (error, { storyId }, context) => {
      if (context?.previousIds) {
        queryClient.setQueryData(hnKeys.bookmarks(), context.previousIds);
      }
      reportError(error, { operation: "bookmark", storyId });
    },
    onSuccess: (_data, { storyId, add }) => {
      // Keep the Bookmarks home screen widget in step with the list.
      syncBookmarksWidget({ force: true });
      // Save the thread so the bookmark reads offline.
      if (add) void prefetchStory(queryClient, storyId);
    },
    onSettled: () => {
      // Refetch to ensure consistency
      queryClient.invalidateQueries({ queryKey: hnKeys.bookmarks() });
    },
  });
}
