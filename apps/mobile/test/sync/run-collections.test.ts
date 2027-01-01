import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { CollectionSyncResult, SyncContext } from "@/lib/sync/engine";
import { runCollections } from "@/lib/sync/run-collections";

const context: SyncContext = {
  cloud: { getString: () => null, setString: () => {} },
  storage: { getItem: async () => null, setItem: async () => {} },
  now: () => 0,
};

const outcome = (
  extra: Partial<CollectionSyncResult> = {}
): CollectionSyncResult => ({
  name: "x",
  pulled: 0,
  removed: 0,
  pushed: 0,
  trimmed: 0,
  wroteRemote: false,
  ...extra,
});
const fails = async (): Promise<CollectionSyncResult> => {
  throw new Error("storage failed");
};

describe("runCollections", () => {
  it("counts nothing as synced when every collection failed", async () => {
    const reported: string[] = [];
    const result = await runCollections(
      [
        { id: "bookmarks", run: fails },
        {
          id: "mutes",
          run: async () => outcome({ remoteProblem: "unsupported" }),
        },
      ],
      context,
      (error) => reported.push(String(error))
    );
    assert.equal(result.synced, 0);
    assert.equal(result.problems, 2);
    assert.equal(reported.length, 2);
  });

  it("still syncs the others when one fails", async () => {
    const result = await runCollections(
      [
        { id: "bookmarks", run: fails },
        { id: "mutes", run: async () => outcome({ pulled: 2 }) },
        {
          id: "hidden",
          run: async () => outcome({ remoteProblem: "corrupt" }),
        },
      ],
      context,
      () => {}
    );
    assert.equal(result.synced, 2);
    assert.deepEqual(result.changed, ["mutes"]);
  });
});
