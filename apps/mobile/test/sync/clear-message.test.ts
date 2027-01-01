import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { clearBookmarksDialog } from "@/lib/sync/clear-message";

describe("clearBookmarksDialog", () => {
  it("uses the singular and the plural", () => {
    assert.equal(clearBookmarksDialog(1, false).title, "Remove 1 bookmark?");
    assert.equal(clearBookmarksDialog(2, false).title, "Remove 2 bookmarks?");
  });

  it("says which devices lose the bookmarks", () => {
    assert.match(
      clearBookmarksDialog(2, true).message,
      /from all your devices that sync with iCloud/
    );
    assert.match(clearBookmarksDialog(2, false).message, /from this device/);
  });
});
