import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import type { HNItem } from "@/lib/hn";
import {
  buildCategoryStories,
  buildTimelineEntries,
  mergeBookmarkStories,
  mergeCategoryStories,
  orderedWidgetStories,
  readStoredStories,
  toWidgetStory,
  type TimelineSchedule,
  type WidgetStory,
} from "@/lib/widgets/stories";

const contract: TimelineSchedule = JSON.parse(
  readFileSync(
    new URL("../../widgets/widget-contract.json", import.meta.url),
    "utf8"
  )
);

function item(id: number, extra: Partial<HNItem> = {}): HNItem {
  return {
    id,
    type: "story",
    title: `Story ${id}`,
    score: id * 10,
    time: 1000 + id,
    descendants: id,
    url: `https://www.example${id}.com/post`,
    by: "someone",
    ...extra,
  };
}

function story(id: number, extra: Partial<WidgetStory> = {}): WidgetStory {
  return { id, title: `Story ${id}`, score: 0, time: 0, comments: 0, ...extra };
}

describe("toWidgetStory", () => {
  it("keeps only the lean fields and strips www from the domain", () => {
    assert.deepEqual(toWidgetStory(item(3)), {
      id: 3,
      title: "Story 3",
      score: 30,
      time: 1003,
      comments: 3,
      domain: "example3.com",
    });
  });

  it("defaults the missing numbers (jobs have no score or comments)", () => {
    const job = toWidgetStory(
      item(4, { score: undefined, descendants: undefined, url: undefined })
    );
    assert.equal(job?.score, 0);
    assert.equal(job?.comments, 0);
    assert.equal(job?.domain, undefined);
  });

  it("drops deleted, dead and untitled items", () => {
    assert.equal(toWidgetStory(item(1, { deleted: true })), null);
    assert.equal(toWidgetStory(item(1, { dead: true })), null);
    assert.equal(toWidgetStory(item(1, { title: undefined })), null);
  });
});

describe("orderedWidgetStories", () => {
  it("keeps the id order, skips missing items and respects the limit", () => {
    const items = [item(1), item(2), item(3, { dead: true }), item(4)];
    assert.deepEqual(
      orderedWidgetStories([4, 9, 3, 1, 2], items, 2).map((s) => s.id),
      [4, 1]
    );
  });
});

describe("buildCategoryStories", () => {
  it("shares one item pool and marks failed lists null", () => {
    const result = buildCategoryStories(
      { top: [1, 2], best: [2, 3], jobs: null },
      [item(1), item(2), item(3)],
      7
    );
    assert.deepEqual(
      result.top?.map((s) => s.id),
      [1, 2]
    );
    assert.deepEqual(
      result.best?.map((s) => s.id),
      [2, 3]
    );
    assert.equal(result.jobs, null);
  });
});

describe("mergeCategoryStories", () => {
  it("keeps the stored stories of a category that failed or came back empty", () => {
    const merged = mergeCategoryStories(
      { top: [story(10)], best: null, new: [] },
      { top: [story(1)], best: [story(2)], new: [story(3)], ask: [story(4)] },
      7
    );
    assert.deepEqual(merged, {
      top: [story(10)],
      best: [story(2)],
      new: [story(3)],
      ask: [story(4)],
    });
  });

  it("returns null when nothing fresh arrived, so the timeline stays untouched", () => {
    assert.equal(
      mergeCategoryStories({ top: null, best: [] }, { top: [story(1)] }, 7),
      null
    );
  });

  it("works without any stored stories", () => {
    assert.deepEqual(
      mergeCategoryStories({ top: [story(1), story(2)] }, {}, 7),
      { top: [story(1), story(2)] }
    );
  });

  it("keeps a full stored list over a partial fetch", () => {
    const stored = [1, 2, 3, 4, 5, 6, 7].map((id) => story(id));
    const partial = [story(8), story(9)];
    assert.equal(
      mergeCategoryStories({ top: partial }, { top: stored }, 7),
      null
    );
    assert.deepEqual(
      mergeCategoryStories(
        { top: partial, best: partial },
        { top: stored, best: [story(3)] },
        7
      ),
      { top: stored, best: partial }
    );
  });

  it("replaces a stored list longer than the current story count", () => {
    const stored = [1, 2, 3, 4, 5, 6, 7, 8].map((id) => story(id));
    const fresh = [11, 12, 13, 14, 15, 16, 17].map((id) => story(id));
    assert.deepEqual(mergeCategoryStories({ top: fresh }, { top: stored }, 7), {
      top: fresh,
    });
  });
});

describe("readStoredStories", () => {
  it("migrates the pre-category array to Top", () => {
    assert.deepEqual(readStoredStories([story(1)]), { top: [story(1)] });
  });

  it("passes a category map through and treats nothing as empty", () => {
    assert.deepEqual(readStoredStories({ best: [story(2)] }), {
      best: [story(2)],
    });
    assert.deepEqual(readStoredStories(undefined), {});
  });
});

describe("mergeBookmarkStories", () => {
  it("follows the bookmark order and prefers fresh copies", () => {
    const merged = mergeBookmarkStories(
      [3, 1, 2],
      [story(1, { score: 99 })],
      [story(1, { score: 1 }), story(2, { score: 2 }), story(3, { score: 3 })]
    );
    assert.deepEqual(
      merged.map((s) => [s.id, s.score]),
      [
        [3, 3],
        [1, 99],
        [2, 2],
      ]
    );
  });

  it("drops bookmarks with no known copy and stories no longer bookmarked", () => {
    assert.deepEqual(
      mergeBookmarkStories([1, 5], [], [story(1), story(2)]).map((s) => s.id),
      [1]
    );
    assert.deepEqual(mergeBookmarkStories([], [story(1)], [story(2)]), []);
  });
});

describe("buildTimelineEntries", () => {
  it("spaces identical props over future dates, then a coarse tail", () => {
    const props = { a: 1 };
    const entries = buildTimelineEntries(props, 1_000, {
      entryCount: 3,
      entrySpacingMinutes: 30,
      tailEntryCount: 2,
      tailEntrySpacingMinutes: 720,
    });
    assert.deepEqual(
      entries.map((e) => (e.date.getTime() - 1_000) / 60_000),
      [0, 30, 60, 90, 810]
    );
    assert.ok(entries.every((e) => e.props === props));
  });

  it("covers a week with the shipped contract", () => {
    const hours = buildTimelineEntries({}, 0, contract).map(
      (e) => e.date.getTime() / 3_600_000
    );
    assert.equal(hours.length, 38);
    assert.deepEqual(hours.slice(22, 26), [11, 11.5, 12, 24]);
    assert.equal(hours.at(-1), 7 * 24);
  });
});
