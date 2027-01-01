import { Share, StyleSheet, View } from "react-native";

import { ErrorState } from "@/components/error-state";
import { HTMLText } from "@/components/story/html-text";
import {
  Card,
  EmptyState,
  Icon,
  IconTile,
  INLINE_ICON_SIZE,
  ListRow,
  ListSection,
  Screen,
  ScrollScreen,
  Skeleton,
  Text,
} from "@/components/ui";
import { useExternalLink } from "@/hooks/use-external-link";
import { usePullToRefresh } from "@/hooks/use-pull-to-refresh";
import { useTheme } from "@/hooks/use-theme";
import { profileStatus, useUser } from "@/hooks/use-user";
import { confirmDestructive } from "@/lib/confirm-destructive";
import { formatMemberSince } from "@/lib/format/time";
import { hapticImpact } from "@/lib/haptics";
import type { HNUser } from "@/lib/hn";

interface UserProfileViewProps {
  userId: string | null;
  onOpenSubmissions: () => void;
  /** Own profile only: opens the Submit sheet. */
  onSubmit?: () => void;
  /** Own profile only. Its rows stay usable when the profile does not load. */
  onLogout?: () => void;
}

const OWN_PROFILE_NOTE = {
  offline: "You're offline",
  error: "Couldn't load your profile",
  missing: "No public activity yet",
} as const;

function ProfileDetails({ user }: { user: HNUser }) {
  const { colors } = useTheme();
  return (
    <>
      <View style={styles.karma}>
        <Text variant="hero" numeric>
          {user.karma.toLocaleString("en-US")}
        </Text>
        <Text variant="label" tone="muted">
          Karma
        </Text>
      </View>
      <View style={styles.since}>
        <Icon
          name="calendar"
          size={INLINE_ICON_SIZE.caption}
          color={colors.mutedForeground}
        />
        <Text variant="caption" tone="muted">
          Member since {formatMemberSince(user.created)}
        </Text>
      </View>
      {user.about ? (
        <View style={[styles.about, { borderTopColor: colors.separator }]}>
          <HTMLText html={user.about} variant="callout" />
        </View>
      ) : null}
    </>
  );
}

function HeroSkeleton() {
  return (
    <Card style={styles.hero}>
      <Skeleton width={64} height={64} radius={32} />
      <Skeleton width="40%" height={22} />
      <Skeleton width="30%" height={44} />
      <Skeleton width="50%" height={14} />
    </Card>
  );
}

export function UserProfileView({
  userId,
  onOpenSubmissions,
  onSubmit,
  onLogout,
}: UserProfileViewProps) {
  const { colors } = useTheme();
  const openLink = useExternalLink();
  const { data: user, isError, fetchStatus, refetch } = useUser(userId);
  const pullToRefresh = usePullToRefresh(refetch);
  const status = profileStatus({ data: user, isError, fetchStatus });
  const isOwn = onLogout !== undefined;
  const submissionsCount = user?.submitted?.length ?? 0;

  if (!isOwn && status === "missing") {
    return (
      <Screen>
        <EmptyState
          icon="block"
          title="User not found"
          message="Hacker News has no public profile with this name."
        />
      </Screen>
    );
  }

  if (!isOwn && (status === "offline" || status === "error")) {
    return (
      <Screen>
        <ErrorState
          title={
            status === "offline" ? "You're offline" : "Couldn't load profile"
          }
          onRetry={() => void refetch()}
        />
      </Screen>
    );
  }

  const hnUrl = `https://news.ycombinator.com/user?id=${userId}`;

  const handleShare = () => {
    hapticImpact();
    void Share.share({ message: hnUrl, url: hnUrl });
  };

  const handleLogout = () => {
    confirmDestructive({
      title: "Sign out",
      message: "Are you sure you want to sign out of Hacker News?",
      confirmLabel: "Sign out",
      onConfirm: () => onLogout?.(),
    });
  };

  const name = user?.id ?? userId ?? "";

  return (
    <ScrollScreen {...pullToRefresh}>
      {status === "loading" ? (
        <HeroSkeleton />
      ) : (
        <Card style={styles.hero}>
          <View
            style={[styles.avatar, { backgroundColor: colors.primaryWash }]}
          >
            <Text variant="title" tone="primary" weight="bold">
              {name.charAt(0).toUpperCase()}
            </Text>
          </View>
          <Text variant="title" numberOfLines={1}>
            {name}
          </Text>
          {user ? (
            <ProfileDetails user={user} />
          ) : status === "ready" ? null : (
            <Text variant="callout" tone="muted">
              {OWN_PROFILE_NOTE[status]}
            </Text>
          )}
        </Card>
      )}

      {user || isOwn ? (
        <ListSection>
          {submissionsCount > 0 ? (
            <ListRow
              title="Submissions"
              value={submissionsCount.toLocaleString("en-US")}
              leading={<IconTile name="stories" hue="orange" />}
              onPress={onOpenSubmissions}
            />
          ) : null}
          {onSubmit ? (
            <ListRow
              title="Submit a story"
              leading={<IconTile name="compose" hue="indigo" />}
              onPress={onSubmit}
            />
          ) : null}
          <ListRow
            title="Open on Hacker News"
            leading={<IconTile name="external" hue="blue" />}
            onPress={() => void openLink(hnUrl)}
          />
          <ListRow
            title="Share profile"
            leading={<IconTile name="share" hue="green" />}
            onPress={handleShare}
          />
        </ListSection>
      ) : null}

      {isOwn ? (
        <ListSection>
          <ListRow
            title="Sign out"
            destructive
            chevron={false}
            leading={<IconTile name="logout" hue="red" />}
            onPress={handleLogout}
          />
        </ListSection>
      ) : null}
    </ScrollScreen>
  );
}

const styles = StyleSheet.create({
  hero: {
    alignItems: "center",
    gap: 8,
    paddingVertical: 24,
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  karma: {
    alignItems: "center",
    gap: 2,
    marginTop: 8,
  },
  since: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  about: {
    alignSelf: "stretch",
    marginTop: 12,
    paddingTop: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
