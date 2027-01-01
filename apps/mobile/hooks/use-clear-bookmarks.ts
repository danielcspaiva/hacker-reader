import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { useBookmarkIds } from "@/hooks/use-bookmarks";
import { useICloudSyncStatus } from "@/hooks/use-icloud-sync-status";
import { confirmDestructive } from "@/lib/confirm-destructive";
import { hapticNotify, Haptics } from "@/lib/haptics";
import { hnKeys } from "@/lib/hn";
import { clearBookmarks } from "@/lib/hn/local/bookmarks";
import { reportError } from "@/lib/observability/report-error";
import { clearBookmarksDialog } from "@/lib/sync/clear-message";
import { syncBookmarksWidget } from "@/lib/widgets/sync";

export function useClearBookmarks() {
  const queryClient = useQueryClient();
  const { data: bookmarkIds = [] } = useBookmarkIds();
  const sync = useICloudSyncStatus();
  const [isClearing, setIsClearing] = useState(false);

  const bookmarkCount = bookmarkIds.length;

  const clearBookmarksLabel =
    bookmarkCount === 0
      ? "Clear Bookmarks"
      : `Clear ${bookmarkCount} ${bookmarkCount === 1 ? "Bookmark" : "Bookmarks"}`;

  const clearAll = async () => {
    try {
      setIsClearing(true);
      await clearBookmarks();
      queryClient.setQueryData<number[]>(hnKeys.bookmarks(), []);
      queryClient.setQueryData(hnKeys.bookmarkedStories(), []);
      queryClient.invalidateQueries({ queryKey: hnKeys.bookmarks() });
      syncBookmarksWidget({ force: true });
      hapticNotify(Haptics.NotificationFeedbackType.Success);
    } catch (error) {
      reportError(error, { operation: "clearBookmarks" });
    } finally {
      setIsClearing(false);
    }
  };

  const confirmClear = () =>
    confirmDestructive({
      ...clearBookmarksDialog(bookmarkCount, sync.available && sync.enabled),
      onConfirm: clearAll,
    });

  return {
    bookmarkCount,
    clearBookmarksLabel,
    isClearing,
    clearAll,
    confirmClear,
  };
}
