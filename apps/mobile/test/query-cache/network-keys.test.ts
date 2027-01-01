import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { hnKeys } from "@/lib/hn/read/keys";
import { isNetworkQuery } from "@/lib/query-cache/network-keys";

/** Every key of the factory whose data only exists on this device. */
const LOCAL = new Set<string>([
  "votes",
  "bookmarks",
  "bookmarkedStories",
  "hidden",
  "readStories",
  "blockedUsers",
  "searchOptions",
  "mutes",
  "icloudSync",
  "recentSearches",
]);

describe("isNetworkQuery", () => {
  it("classifies every key of the factory", () => {
    for (const [name, factory] of Object.entries(hnKeys)) {
      // SAFETY: only the root is read, and no factory looks at its arguments.
      const queryKey = (factory as () => readonly unknown[])();
      assert.equal(isNetworkQuery({ queryKey }), !LOCAL.has(name), name);
    }
  });
});
