import assert from "node:assert/strict";
import { it } from "node:test";

import { addVote, clearVotes, getVotedIds } from "@/lib/hn/local/votes";

import { selectDevice } from "../fake-async-storage";

it("clearVotes forgets the signed-out account's votes", async () => {
  selectDevice(new Map());
  await addVote(1);
  await addVote(2);
  await clearVotes();
  assert.deepEqual(await getVotedIds(), []);
});
