import { StyleSheet, View } from "react-native";

import {
  Button,
  Icon,
  ListRow,
  ListSection,
  ListSlot,
  ScrollScreen,
  Text,
} from "@/components/ui";
import { HN_GUIDELINES_URL } from "@/constants/app-config";
import { GUTTER } from "@/constants/theme";
import { useExternalLink } from "@/hooks/use-external-link";
import { useTheme } from "@/hooks/use-theme";

const PRIVACY_POINTS = [
  "Your password is never stored on this device",
  "All content is moderated by Hacker News",
  "You can hide or flag inappropriate content",
];

export function GuidelinesContent({
  onAccept,
  onCancel,
}: {
  onAccept: () => void;
  onCancel: () => void;
}) {
  const { colors } = useTheme();
  const openLink = useExternalLink();

  return (
    // The buttons scroll with the text: RNScreens formSheets mis-lay out a
    // ScrollView that has siblings (a pinned footer), leaving it blank.
    <ScrollScreen gap={24}>
      <ListSection
        title="Before you sign in"
        footer="By signing in, you agree to the Hacker News Guidelines."
      >
        <ListRow
          title="View Hacker News Guidelines"
          chevron
          onPress={() => openLink(HN_GUIDELINES_URL)}
        />
      </ListSection>

      <ListSection title="Privacy & safety">
        <ListSlot padding={4}>
          {PRIVACY_POINTS.map((point) => (
            <View key={point} style={styles.point}>
              <Icon name="checkmark" size={16} color={colors.success} />
              <Text variant="callout" style={styles.pointText}>
                {point}
              </Text>
            </View>
          ))}
        </ListSlot>
      </ListSection>

      <Text variant="caption" tone="muted" style={styles.disclaimer}>
        Unofficial client. Not affiliated with Y Combinator or Hacker News.
      </Text>

      <View style={styles.footer}>
        <Button
          label="Accept & Continue"
          size="lg"
          fullWidth
          onPress={onAccept}
        />
        <Button
          label="Cancel"
          variant="ghost"
          size="lg"
          fullWidth
          onPress={onCancel}
        />
      </View>
    </ScrollScreen>
  );
}

const styles = StyleSheet.create({
  point: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    paddingHorizontal: GUTTER,
    paddingVertical: 10,
  },
  pointText: { flex: 1 },
  disclaimer: { textAlign: "center", paddingHorizontal: 8 },
  footer: { gap: 4 },
});
