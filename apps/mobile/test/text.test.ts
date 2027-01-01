import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  DEFAULT_TEXT_SIZE,
  isTextSize,
  scaleFont,
  TEXT_SIZE_SCALE,
  TEXT_SIZES,
} from "@/lib/text/text-size";
import {
  hasThreadsToJump,
  nextTopLevelIndex,
  previousTopLevelIndex,
  rowAtLine,
} from "@/lib/text/thread-nav";

// Rows: 0:A 1:a1 2:a2 3:B 4:b1 5:C
const depths = [0, 1, 2, 0, 1, 0];

describe("thread navigation", () => {
  it("goes to the next top-level comment", () => {
    assert.equal(nextTopLevelIndex(depths, 0), 3);
    assert.equal(nextTopLevelIndex(depths, 2), 3);
    assert.equal(nextTopLevelIndex(depths, 3), 5);
    assert.equal(nextTopLevelIndex(depths, -1), 0);
  });

  it("has no next after the last thread", () => {
    assert.equal(nextTopLevelIndex(depths, 5), undefined);
    assert.equal(nextTopLevelIndex([], -1), undefined);
  });

  it("goes to the previous top-level comment", () => {
    assert.equal(previousTopLevelIndex(depths, 5), 3);
    assert.equal(previousTopLevelIndex(depths, 3), 0);
  });

  it("goes to the start of the current thread from a reply", () => {
    assert.equal(previousTopLevelIndex(depths, 4), 3);
    assert.equal(previousTopLevelIndex(depths, 2), 0);
  });

  it("has no previous at the first thread or before any row", () => {
    assert.equal(previousTopLevelIndex(depths, 0), undefined);
    assert.equal(previousTopLevelIndex(depths, -1), undefined);
  });

  it("finds the row at the reading line", () => {
    const tops = [300, 400, 500];
    const at = (line: number) => rowAtLine(3, line, (index) => tops[index]);
    assert.equal(at(-100), -1);
    assert.equal(at(299), -1);
    assert.equal(at(300), 0);
    assert.equal(at(499), 1);
    assert.equal(at(9999), 2);
    assert.equal(
      rowAtLine(3, 9999, () => undefined),
      -1
    );
  });

  it("moves one thread per press when jumps park rows under the header", () => {
    const rowTop = (index: number) => index * 50;
    const topOffset = 108;
    let scrollOffset = -500;
    const press = (direction: typeof nextTopLevelIndex) => {
      const line = scrollOffset + topOffset + 1;
      const target = direction(depths, rowAtLine(depths.length, line, rowTop));
      if (target !== undefined) scrollOffset = rowTop(target) - topOffset;
      return target;
    };
    assert.deepEqual(
      [1, 2, 3, 4].map(() => press(nextTopLevelIndex)),
      [0, 3, 5, undefined]
    );
    assert.deepEqual(
      [1, 2, 3].map(() => press(previousTopLevelIndex)),
      [3, 0, undefined]
    );
  });

  it("needs two top-level comments to show the control", () => {
    assert.equal(hasThreadsToJump([0, 1, 2]), false);
    assert.equal(hasThreadsToJump([0, 1, 0]), true);
    assert.equal(hasThreadsToJump([]), false);
  });
});

describe("text size", () => {
  it("has a multiplier for every size, default being 1", () => {
    for (const size of TEXT_SIZES) assert.ok(TEXT_SIZE_SCALE[size] > 0);
    assert.equal(TEXT_SIZE_SCALE[DEFAULT_TEXT_SIZE], 1);
  });

  it("grows monotonically", () => {
    const scales = TEXT_SIZES.map((size) => TEXT_SIZE_SCALE[size]);
    assert.deepEqual(
      scales,
      [...scales].sort((a, b) => a - b)
    );
  });

  it("validates stored values", () => {
    assert.equal(isTextSize("large"), true);
    assert.equal(isTextSize("huge"), false);
    assert.equal(isTextSize(null), false);
  });

  it("rounds scaled sizes to whole points", () => {
    assert.equal(scaleFont(15, 1.15), 17);
    assert.equal(scaleFont(22, 1), 22);
  });
});
