import { timeAgoSpoken } from "@/lib/format/time";

interface CommentLabelParts {
  by: string;
  /** Unix seconds. */
  time: number;
  isOP: boolean;
  isNew: boolean;
  replyCount: number;
}

/** What VoiceOver reads for a comment's header row. */
export function commentAccessibilityLabel({
  by,
  time,
  isOP,
  isNew,
  replyCount,
}: CommentLabelParts): string {
  return [
    `Comment by ${by}`,
    isOP && "original poster",
    isNew && "new",
    timeAgoSpoken(time),
    replyCount > 0 && `${replyCount} ${replyCount === 1 ? "reply" : "replies"}`,
  ]
    .filter(Boolean)
    .join(", ");
}
