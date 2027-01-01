import { Stack } from "expo-router";
import { type ReactElement, useState } from "react";
import { StyleSheet, View } from "react-native";

import { ErrorState } from "@/components/error-state";
import { StoryCard } from "@/components/story-card";
import { StoryCardSkeleton } from "@/components/story-card-skeleton";
import { SubmissionCommentCard } from "@/components/submission-comment-card";
import {
  Button,
  Card,
  EmptyState,
  ListScreen,
  Segmented,
  Skeleton,
} from "@/components/ui";
import { CARD_GAP } from "@/constants/theme";
import {
  usePrefetchVisibleStories,
  visibleStoryId,
} from "@/hooks/use-prefetch-visible-stories";
import { useUser } from "@/hooks/use-user";
import {
  SUBMISSIONS_PAGE_SIZE,
  useUserSubmissions,
} from "@/hooks/use-user-submissions";
import type { HNItem } from "@/lib/hn";

type SubmissionType = "stories" | "comments";

const TYPE_OPTIONS: { value: SubmissionType; label: string }[] = [
  { value: "stories", label: "Stories" },
  { value: "comments", label: "Comments" },
];

function CommentSkeleton() {
  return (
    <Card style={styles.skeletonCard}>
      <Skeleton width="45%" height={12} />
      <Skeleton width="100%" height={16} />
      <Skeleton width="80%" height={16} />
    </Card>
  );
}

/** With more pages left, an empty list only speaks for the items checked. */
function NoSubmissions({
  type,
  checkedCount,
  loadMore,
}: {
  type: SubmissionType;
  checkedCount: number;
  loadMore?: ReactElement;
}) {
  const icon = type === "stories" ? "document" : "comments";
  if (loadMore) {
    return (
      <EmptyState
        icon={icon}
        title={`No ${type} in the latest ${checkedCount} submissions`}
        action={loadMore}
      />
    );
  }
  return (
    <EmptyState
      icon={icon}
      title={`No ${type} yet`}
      message={
        type === "stories"
          ? "Stories this user submits will show up here."
          : "Comments this user posts will show up here."
      }
    />
  );
}

export function UserSubmissionsList({
  userId,
  title,
}: {
  userId: string | null;
  title: string;
}) {
  const [selectedType, setSelectedType] = useState<SubmissionType>("stories");
  const {
    data: user,
    isPending: isUserPending,
    isError: isUserError,
    fetchStatus: userFetchStatus,
    refetch: refetchUser,
  } = useUser(userId);
  const {
    data: submissions,
    isLoading: isLoadingSubmissions,
    isError: isSubmissionsError,
    fetchStatus: submissionsFetchStatus,
    refetch: refetchSubmissions,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useUserSubmissions(user?.submitted);

  const isWaitingOffline =
    (user === undefined && userFetchStatus === "paused") ||
    (submissions === undefined && submissionsFetchStatus === "paused");
  const isLoading =
    !isWaitingOffline && (isUserPending || isLoadingSubmissions);
  const prefetchVisibleStories = usePrefetchVisibleStories(visibleStoryId);
  const itemType = selectedType === "stories" ? "story" : "comment";
  const pages = submissions?.pages ?? [];
  const items = pages.flat().filter((item) => item.type === itemType);

  // A page can hold nothing of the selected type. The next one is then up to
  // the user: loading on until the list fills could walk thousands of items.
  const lastPageHasItems =
    pages[pages.length - 1]?.some((item) => item.type === itemType) ?? false;
  const loadMoreButton = (
    <Button
      label="Load more"
      variant="secondary"
      loading={isFetchingNextPage}
      onPress={() => void fetchNextPage()}
    />
  );

  const header = (
    <Segmented
      options={TYPE_OPTIONS}
      value={selectedType}
      onChange={setSelectedType}
      style={styles.segmented}
    />
  );

  return (
    <>
      <Stack.Screen options={{ title }} />
      <ListScreen<HNItem>
        {...prefetchVisibleStories}
        data={items}
        isLoading={isLoading}
        skeleton={
          selectedType === "stories" ? (
            <StoryCardSkeleton />
          ) : (
            <CommentSkeleton />
          )
        }
        skeletonCount={4}
        extraData={selectedType}
        keyExtractor={(item) => item.id.toString()}
        getItemType={(item) => item.type}
        ListHeaderComponent={header}
        onLoadMore={
          hasNextPage && lastPageHasItems
            ? () => void fetchNextPage()
            : undefined
        }
        isLoadingMore={isFetchingNextPage && items.length > 0}
        footer={
          hasNextPage && !lastPageHasItems && items.length > 0 ? (
            <View style={styles.loadMore}>{loadMoreButton}</View>
          ) : undefined
        }
        empty={
          isUserError || isSubmissionsError || isWaitingOffline ? (
            <ErrorState
              title={
                isWaitingOffline
                  ? "You're offline"
                  : "Couldn't load submissions"
              }
              onRetry={() => {
                void refetchUser();
                void refetchSubmissions();
              }}
            />
          ) : (
            <NoSubmissions
              type={selectedType}
              checkedCount={pages.length * SUBMISSIONS_PAGE_SIZE}
              loadMore={hasNextPage ? loadMoreButton : undefined}
            />
          )
        }
        renderItem={({ item }) =>
          item.type === "story" ? (
            <StoryCard story={item} />
          ) : (
            <SubmissionCommentCard comment={item} />
          )
        }
      />
    </>
  );
}

const styles = StyleSheet.create({
  segmented: {
    paddingBottom: 16,
  },
  loadMore: {
    alignItems: "center",
    paddingVertical: 12,
  },
  skeletonCard: {
    gap: 10,
    marginBottom: CARD_GAP,
  },
});
