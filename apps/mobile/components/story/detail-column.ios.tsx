import type { ReactNode } from "react";
import { StyleSheet } from "react-native";
import {
  ScreenStack,
  ScreenStackItem,
  type HeaderBarButtonItem,
  type HeaderBarButtonItemSubmenu,
} from "react-native-screens";

import type { StoryToolbarProps } from "@/components/story/story-toolbar";
import { ICON_GLYPHS, type IconName } from "@/components/ui";
import { useExternalLink } from "@/hooks/use-external-link";
import { useTheme } from "@/hooks/use-theme";

type MenuItem = HeaderBarButtonItemSubmenu["items"][number];

function menuAction(
  title: string,
  icon: IconName,
  onPress: () => void,
  destructive = false
): MenuItem {
  return {
    type: "action",
    title,
    icon: { type: "sfSymbol", name: ICON_GLYPHS[icon].ios },
    destructive,
    onPress,
  };
}

/**
 * Navigation bar for the split view's detail pane, the counterpart of
 * `ListColumn`: as wide as the pane, with the same actions `StoryToolbar` puts
 * in the window bar of a pushed story.
 */
export function DetailColumn({
  story,
  actions,
  hasThreads,
  onCollapseAll,
  onExpandAll,
  children,
}: StoryToolbarProps & { children: ReactNode }): ReactNode {
  const { scheme, colors } = useTheme();
  const openLink = useExternalLink();
  const { isBookmarked, muteDomain } = actions;
  const url = story.url;

  const menuItems: MenuItem[] = [
    menuAction("Share", "share", actions.handleShare),
  ];
  if (url) {
    menuItems.push(
      menuAction("Open in Browser", "safari", () => void openLink(url))
    );
  }
  if (hasThreads) {
    menuItems.push({
      type: "submenu",
      displayInline: true,
      items: [
        menuAction("Collapse All", "collapseAll", onCollapseAll),
        menuAction("Expand All", "expandAll", onExpandAll),
      ],
    });
  }
  const moderation = [menuAction("Hide", "hide", actions.handleHide)];
  if (muteDomain) {
    moderation.push(
      menuAction(`Mute ${muteDomain}`, "mute", actions.handleMuteDomain)
    );
  }
  moderation.push(
    menuAction("Flag", "flag", actions.handleFlag, true),
    menuAction("Block User", "block", actions.handleBlockUser, true)
  );
  menuItems.push({ type: "submenu", displayInline: true, items: moderation });

  const headerRightItems: HeaderBarButtonItem[] = [
    {
      type: "button",
      icon: {
        type: "sfSymbol",
        name: ICON_GLYPHS[isBookmarked ? "bookmarkFilled" : "bookmark"].ios,
      },
      tintColor: isBookmarked ? colors.primary : undefined,
      accessibilityLabel: isBookmarked ? "Remove bookmark" : "Bookmark",
      onPress: actions.handleBookmark,
    },
    {
      type: "menu",
      icon: { type: "sfSymbol", name: ICON_GLYPHS.more.ios },
      accessibilityLabel: "More actions",
      menu: { items: menuItems },
    },
  ];

  return (
    <ScreenStack style={styles.fill}>
      <ScreenStackItem
        activityState={2}
        gestureEnabled={false}
        screenId="detail-column"
        stackAnimation="none"
        // The bar has no title, so without this UIKit only blurs behind its
        // buttons and comments run through the status bar.
        scrollEdgeEffects={{
          top: "hard",
          bottom: "automatic",
          left: "automatic",
          right: "automatic",
        }}
        style={[styles.fill, { backgroundColor: colors.background }]}
        contentStyle={{ backgroundColor: colors.background }}
        headerConfig={{
          hideShadow: true,
          hideBackButton: true,
          backgroundColor: "transparent",
          color: colors.primary,
          translucent: true,
          experimental_userInterfaceStyle: scheme,
          headerRightBarButtonItems: headerRightItems,
        }}
      >
        {children}
      </ScreenStackItem>
    </ScreenStack>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
});
