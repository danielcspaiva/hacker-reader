import { useWindowDimensions } from "react-native";

/** True from the first accessibility text size up, when rows need to reflow. */
export function useIsLargeText(): boolean {
  return useWindowDimensions().fontScale >= 1.5;
}
