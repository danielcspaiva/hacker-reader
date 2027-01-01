import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  applyOwnEdits,
  recordDeletedComment,
  recordPostedReply,
} from "@/lib/hn/read/own-edits";
import type { Comment } from "@/lib/hn/types";

// The module holds one session's edits, so each test uses its own ids.
const c = (id: number, children: Comment[] = []): Comment => ({
  id,
  by: "u",
  time: 0,
  text: "t",
  children,
});

const ids = (comments: Comment[]): number[] =>
  comments.flatMap((comment) => [comment.id, ...ids(comment.children)]);

describe("applyOwnEdits", () => {
  it("returns the fetched thread as is without edits", () => {
    const fetched = [c(1, [c(2)])];
    assert.equal(applyOwnEdits(fetched), fetched);
  });

  it("keeps a deleted reply out of a thread that still has it", () => {
    recordDeletedComment(12);
    const fetched = () => [c(10, [c(11, [c(12)])])];
    assert.deepEqual(ids(applyOwnEdits(fetched())), [10, 11]);
    assert.deepEqual(ids(applyOwnEdits(fetched())), [10, 11]);
  });

  it("puts a posted reply back under its parent until the server has it", () => {
    recordPostedReply(21, c(25));
    const stale = () => [c(20, [c(21, [c(22)])])];
    assert.deepEqual(ids(applyOwnEdits(stale())), [20, 21, 22, 25]);

    const indexed = [c(20, [c(21, [c(22), c(25)])])];
    assert.deepEqual(ids(applyOwnEdits(indexed)), [20, 21, 22, 25]);
    // Forgotten now: a later fetch is taken at its word.
    assert.deepEqual(ids(applyOwnEdits(stale())), [20, 21, 22]);
  });

  it("drops a posted reply the user then deletes", () => {
    recordPostedReply(30, c(31));
    recordDeletedComment(31);
    assert.deepEqual(ids(applyOwnEdits([c(30)])), [30]);
  });

  it("leaves other threads alone, and keeps the reply for its own", () => {
    recordPostedReply(40, c(41));
    assert.deepEqual(ids(applyOwnEdits([c(50)])), [50]);
    assert.deepEqual(ids(applyOwnEdits([c(40)])), [40, 41]);
  });
});
