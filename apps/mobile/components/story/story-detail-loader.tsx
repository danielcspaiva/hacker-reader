import { StyleSheet, View } from "react-native";

import { ErrorState } from "@/components/error-state";
import { StoryDetail } from "@/components/story/story-detail";
import { StoryDetailSkeleton } from "@/components/story/story-detail-skeleton";
import { EmptyState } from "@/components/ui";
import { usePullToRefresh } from "@/hooks/use-pull-to-refresh";
import { StoryNotFoundError, useStory } from "@/hooks/use-story";
import { useTheme } from "@/hooks/use-theme";

interface StoryDetailLoaderProps {
  storyId: number;
  /** A comment to scroll to and highlight (deep link). */
  commentId?: string;
  isInsidePreview?: boolean;
  /** Rendered in the split view's detail pane, not as its own screen. */
  embedded?: boolean;
}

/** Fetches a story and shows its loading, error and not-found states. */
export function StoryDetailLoader({
  storyId,
  commentId,
  isInsidePreview = false,
  embedded = false,
}: StoryDetailLoaderProps) {
  const {
    data: story,
    isPending,
    error,
    refetch,
    fetchStatus,
  } = useStory(storyId);
  const { refreshing, onRefresh } = usePullToRefresh(refetch);
  const { colors } = useTheme();

  let body;
  if (story) {
    body = (
      <StoryDetail
        story={story}
        commentId={commentId}
        isInsidePreview={isInsidePreview}
        embedded={embedded}
        onRefresh={onRefresh}
        isRefreshing={refreshing}
      />
    );
  } else if (!storyId || error instanceof StoryNotFoundError) {
    body = <EmptyState icon="warning" title="Story not found" />;
  } else if (isPending && fetchStatus !== "paused") {
    // Idle counts as loading too: the saved cache is still being restored.
    body = <StoryDetailSkeleton />;
  } else {
    // Paused: offline with no saved copy of this story.
    body = (
      <ErrorState
        title={
          fetchStatus === "paused"
            ? "You're offline"
            : "Couldn't load this story"
        }
        onRetry={() => void refetch()}
      />
    );
  }

  return (
    <View
      style={[
        styles.fill,
        {
          backgroundColor: isInsidePreview ? colors.card : colors.background,
        },
      ]}
    >
      {body}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
});
