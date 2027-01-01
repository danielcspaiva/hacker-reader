import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { commentAccessibilityLabel } from "@/components/story/comment-label";

const threeHoursAgo = () => Date.now() / 1000 - 3 * 3600 - 5;

describe("commentAccessibilityLabel", () => {
  it("says who, the badges, the age and the replies", () => {
    assert.equal(
      commentAccessibilityLabel({
        by: "alice",
        time: threeHoursAgo(),
        isOP: true,
        isNew: true,
        replyCount: 4,
      }),
      "Comment by alice, original poster, new, 3 hours ago, 4 replies"
    );
  });

  it("uses the singular, and leaves out what does not apply", () => {
    const base = {
      by: "bob",
      time: threeHoursAgo(),
      isOP: false,
      isNew: false,
    };
    assert.equal(
      commentAccessibilityLabel({ ...base, replyCount: 1 }),
      "Comment by bob, 3 hours ago, 1 reply"
    );
    assert.equal(
      commentAccessibilityLabel({ ...base, replyCount: 0 }),
      "Comment by bob, 3 hours ago"
    );
  });
});
