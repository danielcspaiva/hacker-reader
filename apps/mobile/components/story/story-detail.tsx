import { FlashList, type FlashListRef } from "@shopify/flash-list";
import { Stack } from "expo-router";
import { useEffect, useRef, useState } from "react";

import { useHeaderOverlapInset } from "@/components/navigation/large-title-stack";
import { OfflineBanner } from "@/components/offline-banner";
import { CommentItem } from "@/components/story/comment-item";
import { DetailColumn } from "@/components/story/detail-column";
import {
  StoryCommentInput,
  type Composer,
} from "@/components/story/story-comment-input";
import { StoryHeader } from "@/components/story/story-header";
import {
  StoryToolbar,
  type StoryToolbarProps,
} from "@/components/story/story-toolbar";
import { ThreadControls } from "@/components/story/thread-controls";
import {
  EmptyState,
  ThemedRefreshControl,
  useScreenBottomInset,
} from "@/components/ui";
import { GUTTER } from "@/constants/theme";
import { useHNAuth } from "@/contexts/hn-auth-context";
import { useReadableGutter } from "@/contexts/pane-width-context";
import { useAnalytics } from "@/hooks/use-analytics";
import { useBlockedUsers } from "@/hooks/use-blocked-users";
import { useCommentActions } from "@/hooks/use-comment-actions";
import { useIsOffline } from "@/hooks/use-is-offline";
import {
  scrollToCommentRow,
  useScrollToComment,
} from "@/hooks/use-scroll-to-comment";
import { useStoryActions } from "@/hooks/use-story-actions";
import { useStoryVisit } from "@/hooks/use-story-visit";
import { AnalyticsEvent } from "@/lib/analytics/posthog-events";
import { AnalyticsProperty } from "@/lib/analytics/posthog-properties";
import { hapticImpact } from "@/lib/haptics";
import {
  flattenComments,
  isNewComment,
  type Comment,
  type FlatComment,
  type StoryWithComments,
} from "@/lib/hn";
import { maybeRequestStoreReview, noteStoryRead } from "@/lib/store-review";
import {
  hasThreadsToJump,
  nextTopLevelIndex,
  previousTopLevelIndex,
  rowAtLine,
} from "@/lib/text/thread-nav";

interface StoryDetailProps {
  story: StoryWithComments;
  /** A comment to scroll to and highlight (deep link). */
  commentId?: string;
  /** Inside a peek preview: no header toolbar, no view tracking. */
  isInsidePreview: boolean;
  /** In the split view's detail pane: no window header, the pane draws its own. */
  embedded?: boolean;
  onRefresh: () => void;
  isRefreshing: boolean;
}

/** A loaded story: header, the comment thread and the comment box. */
export function StoryDetail({
  story,
  commentId,
  isInsidePreview,
  embedded = false,
  onRefresh,
  isRefreshing,
}: StoryDetailProps) {
  const listRef = useRef<FlashListRef<FlatComment>>(null);
  const headerInset = useHeaderOverlapInset();
  const scrollOffset = headerInset + 8;
  const bottomInset = useScreenBottomInset();
  const readableGutter = useReadableGutter(0);
  const analytics = useAnalytics();
  const { isAuthenticated } = useHNAuth();
  const { isBlocked } = useBlockedUsers();
  const isOffline = useIsOffline();
  const actions = useStoryActions(story, "story_detail");
  const [collapsedIds, setCollapsedIds] = useState<Set<number>>(new Set());
  // Story title shows in the nav bar once the hero title scrolls under it.
  const titleBottom = useRef(Infinity);
  const [titleInHeader, setTitleInHeader] = useState(false);
  const previousVisit = useStoryVisit(story, isInsidePreview);
  const lastNewCommentId = useRef<number | null>(null);
  // Row a thread jump is still scrolling to, so quick repeated taps move on.
  const jumpingTo = useRef<number | undefined>(undefined);
  const [composer, setComposer] = useState<Composer | null>(null);
  const openCommentActions = useCommentActions({
    storyId: story.id,
    onReply: (replyTo) => setComposer({ replyTo }),
  });

  useEffect(() => {
    if (isInsidePreview) return;
    analytics.track(AnalyticsEvent.STORY_VIEWED, {
      [AnalyticsProperty.STORY_ID]: story.id,
      [AnalyticsProperty.STORY_TITLE]: story.title,
      [AnalyticsProperty.STORY_SCORE]: story.score,
      [AnalyticsProperty.HAS_URL]: !!story.url,
      [AnalyticsProperty.COMMENT_COUNT]: story.descendants || 0,
    });
  }, [story, isInsidePreview, analytics]);

  // Count the read, and ask for a rating (rarely) once the reader leaves.
  useEffect(() => {
    if (isInsidePreview) return;
    void noteStoryRead();
    return () => void maybeRequestStoreReview();
  }, [story.id, isInsidePreview]);

  // Deleted/dead comments have no text: drop the row but keep its replies.
  const flatComments = flattenComments(story.comments, 0, collapsedIds).filter(
    (item) => !!item.comment.text && !isBlocked(item.comment.by)
  );

  const highlightedId = useScrollToComment({
    listRef,
    commentId,
    index: commentId
      ? flatComments.findIndex((item) => item.comment.id === Number(commentId))
      : -1,
    topOffset: scrollOffset,
  });

  const newRowIndexes = flatComments.flatMap((item, index) =>
    isNewComment(item.comment.id, previousVisit) ? [index] : []
  );

  const scrollToNextNewComment = () => {
    // The next new comment below the last one jumped to, wrapping round.
    const lastIndex = flatComments.findIndex(
      (item) => item.comment.id === lastNewCommentId.current
    );
    const nextIndex =
      newRowIndexes.find((index) => index > lastIndex) ?? newRowIndexes[0];
    lastNewCommentId.current = flatComments[nextIndex].comment.id;
    analytics.track(AnalyticsEvent.NEXT_NEW_COMMENT_TAPPED, {
      [AnalyticsProperty.STORY_ID]: story.id,
      [AnalyticsProperty.NEW_COMMENT_COUNT]: newRowIndexes.length,
    });
    scrollToCommentRow(listRef, nextIndex, scrollOffset);
  };

  const depths = flatComments.map((item) => item.depth);

  const jumpToThread = (direction: "next" | "previous") => {
    const list = listRef.current;
    if (!list) return;
    // Where a jump parks a row's top edge, plus a point for rounding.
    const line =
      list.getAbsoluteLastScrollOffset() -
      list.getFirstItemOffset() +
      scrollOffset +
      1;
    const current =
      jumpingTo.current ??
      rowAtLine(depths.length, line, (index) => list.getLayout(index)?.y);
    const target =
      direction === "next"
        ? nextTopLevelIndex(depths, current)
        : previousTopLevelIndex(depths, current);
    if (target === undefined) return;
    jumpingTo.current = target;
    void list
      .scrollToIndex({
        index: target,
        animated: true,
        viewPosition: 0,
        viewOffset: -scrollOffset,
      })
      .then(() => {
        if (jumpingTo.current === target) jumpingTo.current = undefined;
      });
  };

  const collapseAllThreads = () =>
    setCollapsedIds(
      new Set(
        story.comments
          .filter((comment) => (comment.children?.length ?? 0) > 0)
          .map((comment) => comment.id)
      )
    );

  const expandAllThreads = () => setCollapsedIds(new Set());

  const toggleCollapse = (comment: Comment) => {
    if (!collapsedIds.has(comment.id)) {
      analytics.track(AnalyticsEvent.COMMENT_COLLAPSED, {
        [AnalyticsProperty.COMMENT_ID]: comment.id,
        [AnalyticsProperty.CHILD_COUNT]: comment.children?.length || 0,
      });
    }
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (!next.delete(comment.id)) next.add(comment.id);
      return next;
    });
  };

  const toolbar: StoryToolbarProps = {
    story,
    actions,
    hasThreads: story.comments.some(
      (comment) => (comment.children?.length ?? 0) > 0
    ),
    onCollapseAll: collapseAllThreads,
    onExpandAll: expandAllThreads,
  };

  const content = (
    <>
      {isInsidePreview || embedded ? null : (
        <>
          <Stack.Screen
            options={{ title: titleInHeader ? (story.title ?? "") : "" }}
          />
          <StoryToolbar {...toolbar} />
        </>
      )}
      <FlashList
        ref={listRef}
        data={flatComments}
        renderItem={({ item }) => (
          <CommentItem
            comment={item.comment}
            depth={item.depth}
            replyCount={item.replyCount}
            isCollapsed={collapsedIds.has(item.comment.id)}
            isOP={!!story.by && item.comment.by === story.by}
            isNew={isNewComment(item.comment.id, previousVisit)}
            isHighlighted={highlightedId === item.comment.id}
            onToggleCollapse={toggleCollapse}
            onOpenActions={openCommentActions}
          />
        )}
        keyExtractor={(item) => item.comment.id.toString()}
        ListHeaderComponent={
          <>
            {isOffline && !isInsidePreview ? (
              <OfflineBanner inset={GUTTER} />
            ) : null}
            <StoryHeader
              story={story}
              hasVoted={actions.hasVoted}
              onVote={actions.handleVote}
              onTitleBottomChange={(bottom) => {
                titleBottom.current = bottom;
              }}
            />
          </>
        }
        ListEmptyComponent={
          <EmptyState
            icon="comments"
            title="No comments yet"
            message="Be the first to reply."
            fill={false}
          />
        }
        contentInsetAdjustmentBehavior="automatic"
        scrollEventThrottle={16}
        onScroll={(e) => {
          if (isInsidePreview || embedded) return;
          // contentOffset.y is negative by the inset while adjusted, so the
          // title is under the bar once y passes its bottom edge minus that.
          const y = e.nativeEvent.contentOffset.y;
          const past = y + headerInset > titleBottom.current;
          if (past !== titleInHeader) setTitleInHeader(past);
        }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        refreshControl={
          <ThemedRefreshControl
            refreshing={isRefreshing}
            onRefresh={() => {
              if (!isRefreshing) {
                hapticImpact();
                onRefresh();
              }
            }}
          />
        }
        contentContainerStyle={{
          paddingHorizontal: readableGutter,
          paddingBottom: bottomInset + (isAuthenticated ? 72 : 0),
        }}
      />

      {isInsidePreview ? null : (
        <ThreadControls
          newCommentCount={newRowIndexes.length}
          showThreadNav={hasThreadsToJump(depths)}
          reserveComposeButton={isAuthenticated && composer === null}
          onNextNewComment={scrollToNextNewComment}
          onNextThread={() => jumpToThread("next")}
          onPreviousThread={() => jumpToThread("previous")}
        />
      )}

      <StoryCommentInput
        storyId={story.id}
        composer={composer}
        onOpen={() => setComposer({ replyTo: null })}
        onClose={() => setComposer(null)}
      />
    </>
  );

  return embedded ? (
    <DetailColumn {...toolbar}>{content}</DetailColumn>
  ) : (
    content
  );
}
