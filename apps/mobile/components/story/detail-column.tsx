import type { ReactNode } from "react";

import type { StoryToolbarProps } from "@/components/story/story-toolbar";

/**
 * The split view's detail pane. iOS (`detail-column.ios.tsx`) draws a
 * navigation bar with the story actions; other platforms render the story as is.
 */
export function DetailColumn({
  children,
}: StoryToolbarProps & { children: ReactNode }): ReactNode {
  return children;
}
