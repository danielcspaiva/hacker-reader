import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";

import { useFeedCategory } from "@/contexts/feed-category-context";
import { parseStoryCategory } from "@/lib/hn";

/**
 * Deep link `hnclient://feed/{category}` (the Stories widget's header and
 * background): pick that category, then return to the feed already in the
 * stack. A `<Redirect>` would replace only this route and leave two feeds.
 */
export default function FeedCategoryLink() {
  const { category } = useLocalSearchParams<{ category?: string }>();
  const { setCategory } = useFeedCategory();
  const router = useRouter();

  useFocusEffect(() => {
    const parsed = parseStoryCategory(category);
    if (parsed) setCategory(parsed);
    router.dismissTo("/(tabs)/feed");
  });

  return null;
}
