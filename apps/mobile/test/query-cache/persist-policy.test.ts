import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { hnKeys } from "@/lib/hn/read/keys";
import { DEFAULT_SEARCH_OPTIONS } from "@/lib/hn/read/search-params";
import {
  selectThreadsToPrefetch,
  runWithConcurrency,
} from "@/lib/query-cache/bookmark-prefetch";
import { isOfflineState } from "@/lib/query-cache/offline";
import {
  PersistedCacheTooLargeError,
  PERSIST_MAX_AGE_MS,
  fitWithinLimit,
  rankPersistedStoryIds,
  serializeWithinLimit,
  shouldPersistQuery,
  storyQueryEntries,
  trimPersistedData,
} from "@/lib/query-cache/persist-policy";

const ok = { status: "success", dataUpdatedAt: 1 };
const query = (queryKey: readonly unknown[], state = ok) => ({
  queryKey,
  state,
});
const none = new Set<number>();

describe("shouldPersistQuery", () => {
  it("keeps successful category feeds", () => {
    assert.equal(shouldPersistQuery(query(hnKeys.stories("top")), none), true);
    assert.equal(shouldPersistQuery(query(hnKeys.stories("jobs")), none), true);
  });

  it("keeps a feed whose refetch failed: its data is still there", () => {
    const failed = { status: "error", dataUpdatedAt: 1 };
    assert.equal(
      shouldPersistQuery(query(hnKeys.stories("top"), failed), none),
      true
    );
  });

  it("skips feeds that never loaded", () => {
    const pending = { status: "pending", dataUpdatedAt: 0 };
    const error = { status: "error", dataUpdatedAt: 0 };
    assert.equal(
      shouldPersistQuery(query(hnKeys.stories("top"), pending), none),
      false
    );
    assert.equal(
      shouldPersistQuery(query(hnKeys.stories("top"), error), none),
      false
    );
  });

  it("keeps only the chosen story threads", () => {
    const chosen = new Set([7]);
    assert.equal(shouldPersistQuery(query(hnKeys.story(7)), chosen), true);
    assert.equal(shouldPersistQuery(query(hnKeys.story(8)), chosen), false);
  });

  it("never keeps local stores, auth-adjacent, search or lookup queries", () => {
    const everything = new Set([1]);
    const keys = [
      hnKeys.bookmarks(),
      hnKeys.bookmarkedStories(),
      hnKeys.votes(),
      hnKeys.hidden(),
      hnKeys.readStories(),
      hnKeys.blockedUsers(),
      hnKeys.mutes(),
      hnKeys.searchOptions(),
      hnKeys.recentSearches(),
      hnKeys.search("rust", DEFAULT_SEARCH_OPTIONS),
      hnKeys.item(1),
      hnKeys.user("pg"),
      hnKeys.submissions([1]),
      hnKeys.ogMetadata("https://example.com"),
      hnKeys.frontPage("2026-09-01"),
      hnKeys.commentStory(1),
      ["session"],
      ["auth"],
    ];
    for (const key of keys) {
      assert.equal(shouldPersistQuery(query(key), everything), false, `${key}`);
    }
  });

  it("does not treat the stories prefix alone as a feed", () => {
    assert.equal(shouldPersistQuery(query(hnKeys.allStories()), none), false);
  });
});

describe("rankPersistedStoryIds", () => {
  const cached = [1, 2, 3, 4, 5].map((id) => ({ id, dataUpdatedAt: id * 10 }));
  const read = [
    { id: 1, readAt: 100 },
    { id: 2, readAt: 200 },
    { id: 77, readAt: 300 },
  ];

  it("puts bookmarks first, then opened stories, then prefetched ones", () => {
    assert.deepEqual(
      rankPersistedStoryIds({ cached, read, bookmarkedIds: [3, 88] }),
      [3, 2, 1, 5, 4]
    );
  });

  it("caps only the stories that aren't bookmarked, opened ones staying", () => {
    assert.deepEqual(
      rankPersistedStoryIds({ cached, read, bookmarkedIds: [3, 4], limit: 2 }),
      [3, 4, 2, 1]
    );
  });

  it("keeps every thread while the bookmarks haven't loaded", () => {
    assert.deepEqual(
      rankPersistedStoryIds({ cached, bookmarkedIds: undefined, limit: 2 }),
      [5, 4, 3, 2, 1]
    );
  });

  it("reads story ids from story queries that hold a thread", () => {
    const entries = storyQueryEntries([
      query(hnKeys.story(5), { status: "success", dataUpdatedAt: 9 }),
      query(hnKeys.story(6), { status: "pending", dataUpdatedAt: 0 }),
      query(hnKeys.story(7), { status: "error", dataUpdatedAt: 3 }),
      query(hnKeys.stories("top")),
      query(hnKeys.item(5)),
    ]);
    assert.deepEqual(entries, [
      { id: 5, dataUpdatedAt: 9 },
      { id: 7, dataUpdatedAt: 3 },
    ]);
  });
});

describe("trimPersistedData", () => {
  const pages = [[1], [2], [3], [4]];
  it("keeps the first two pages of an infinite query", () => {
    const data = { pages, pageParams: [0, 30, 60, 90] };
    assert.deepEqual(trimPersistedData(data), {
      pages: [[1], [2]],
      pageParams: [0, 30],
    });
  });

  it("leaves short lists and other data alone", () => {
    const short = { pages: [[1]], pageParams: [0] };
    assert.equal(trimPersistedData(short), short);
    const story = { id: 1, comments: [] };
    assert.equal(trimPersistedData<object>(story), story);
  });
});

describe("serializeWithinLimit", () => {
  it("returns the JSON under the limit", () => {
    assert.equal(serializeWithinLimit({ a: 1 }, 100), '{"a":1}');
  });

  it("throws a typed error over the limit instead of returning it", () => {
    assert.throws(
      () => serializeWithinLimit({ text: "x".repeat(200) }, 100),
      (error) =>
        error instanceof PersistedCacheTooLargeError && error.chars > 100
    );
  });
});

describe("PERSIST_MAX_AGE_MS", () => {
  it("survives a trip, and fits a 32-bit timer as the queries' gcTime", () => {
    assert.ok(PERSIST_MAX_AGE_MS >= 7 * 24 * 60 * 60 * 1000);
    assert.ok(PERSIST_MAX_AGE_MS < 2 ** 31);
  });
});

describe("isOfflineState", () => {
  it("is offline only when the OS says so", () => {
    assert.equal(isOfflineState({}), false);
    assert.equal(isOfflineState({ isConnected: true }), false);
    assert.equal(isOfflineState({ isConnected: false }), true);
    assert.equal(
      isOfflineState({ isConnected: true, isInternetReachable: false }),
      true
    );
  });
});

describe("bookmark prefetch", () => {
  it("skips cached threads and caps the count", () => {
    const ids = Array.from({ length: 80 }, (_, i) => i + 1);
    const picked = selectThreadsToPrefetch(ids, (id) => id <= 10, 50);
    assert.equal(picked.length, 50);
    assert.equal(picked[0], 11);
  });

  it("never runs more than the concurrency at once and survives failures", async () => {
    let active = 0;
    let peak = 0;
    const done: number[] = [];
    await runWithConcurrency([1, 2, 3, 4, 5, 6, 7, 8, 9], 4, async (n) => {
      active++;
      peak = Math.max(peak, active);
      await new Promise((r) => setTimeout(r, 5));
      active--;
      if (n === 3) throw new Error("boom");
      done.push(n);
    });
    assert.equal(peak, 4);
    assert.equal(done.length, 8);
  });
});

describe("fitWithinLimit", () => {
  const entry = (queryKey: readonly unknown[], at: number, size: number) => ({
    queryKey,
    state: { status: "success", dataUpdatedAt: at, data: "x".repeat(size) },
  });
  const client = (queries: ReturnType<typeof entry>[]) => ({
    timestamp: 0,
    buster: "b",
    clientState: { mutations: [], queries },
  });

  it("returns the full payload when it fits", () => {
    const value = client([entry(hnKeys.stories("top"), 1, 10)]);
    assert.equal(fitWithinLimit(value, [], 10_000), JSON.stringify(value));
  });

  it("drops the threads least worth keeping until it fits", () => {
    const value = client([
      entry(hnKeys.story(1), 9, 400),
      entry(hnKeys.stories("top"), 1, 100),
      entry(hnKeys.story(2), 1, 400),
      entry(hnKeys.story(3), 9, 400),
    ]);
    const json = fitWithinLimit(value, [2, 1, 3], 900);
    assert.ok(json.length <= 900);
    const out = JSON.parse(json);
    const keys = out.clientState.queries.map(
      (q: { queryKey: unknown[] }) => q.queryKey
    );
    assert.deepEqual(keys, [hnKeys.stories("top"), hnKeys.story(2)]);
  });

  it("stringifies the client at most twice however many threads go", () => {
    let passes = 0;
    const value = {
      ...client(
        Array.from({ length: 200 }, (_, id) => entry(hnKeys.story(id), id, 100))
      ),
      get timestamp() {
        passes++;
        return 0;
      },
    };
    fitWithinLimit(value, [], 2_000);
    // One more read for the object spread of the trimmed client.
    assert.ok(passes <= 2, `${passes} passes`);
  });

  it("throws when the feeds alone are over budget", () => {
    const value = client([entry(hnKeys.stories("top"), 1, 500)]);
    assert.throws(
      () => fitWithinLimit(value, [], 100),
      (error) => error instanceof PersistedCacheTooLargeError
    );
  });
});
