import { StyleSheet, View } from "react-native";

import { Badge, Icon, Text } from "@/components/ui";
import { useIsLargeText } from "@/hooks/use-is-large-text";
import { useTheme } from "@/hooks/use-theme";
import { timeAgo } from "@/lib/format/time";
import type { HNItem } from "@/lib/hn";

interface StoryCardMetadataProps {
  story: HNItem;
  hasVoted: boolean;
  /** Comments added since your last visit; a "+N" badge when above 0. */
  newComments?: number;
}

/** Points and comments on the left, author and age on the right. */
export function StoryCardMetadata({
  story,
  hasVoted,
  newComments = 0,
}: StoryCardMetadataProps) {
  const { colors } = useTheme();
  const isLargeText = useIsLargeText();
  const comments = story.descendants || 0;
  const points = story.score ?? 0;

  return (
    <View style={[styles.row, isLargeText && styles.wrap]}>
      <View
        style={styles.stats}
        accessible
        accessibilityLabel={`${points} points, ${comments} comments${newComments > 0 ? `, ${newComments} new` : ""}`}
      >
        <View style={styles.stat}>
          <Icon
            name="upvote"
            inline="caption"
            weight="semibold"
            color={hasVoted ? colors.primaryInk : colors.mutedForeground}
          />
          <Text
            variant="caption"
            weight="semibold"
            numeric
            tone={hasVoted ? "primary" : "muted"}
          >
            {points}
          </Text>
        </View>
        <View style={styles.stat}>
          <Icon
            name="comments"
            inline="caption"
            weight="semibold"
            color={colors.mutedForeground}
          />
          <Text variant="caption" weight="semibold" numeric tone="muted">
            {comments}
          </Text>
          {newComments > 0 ? (
            <Badge label={`+${newComments}`} tone="primary" />
          ) : null}
        </View>
      </View>
      <View style={styles.byline}>
        {story.by ? (
          <Text
            variant="caption"
            tone="muted"
            numberOfLines={1}
            style={styles.by}
          >
            {story.by}
          </Text>
        ) : null}
        <Text variant="caption" tone="muted" numberOfLines={1}>
          {story.by ? " · " : ""}
          {timeAgo(story.time || 0)}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  wrap: {
    flexWrap: "wrap",
    rowGap: 0,
  },
  stats: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  stat: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  // The author truncates before the age does.
  byline: {
    flexShrink: 1,
    flexDirection: "row",
  },
  by: {
    flexShrink: 1,
  },
});
