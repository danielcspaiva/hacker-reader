import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { HNItem, StoryWithComments } from "@/lib/hn/types";
import { resolveBookmarkedStories } from "@/lib/query-cache/bookmarked-stories";

const thread = (id: number): StoryWithComments => ({
  id,
  title: `saved ${id}`,
  by: "pg",
  time: 1,
  score: 10,
  comments: [{ id: 99, by: "x", time: 2, children: [] }],
});
const item = (id: number): HNItem => ({ id, title: `live ${id}` });

/** Sources where the ids in each list exist. */
function sources(has: {
  online?: boolean;
  items?: number[];
  live?: number[];
  saved?: number[];
  shown?: number[];
}) {
  const fetched: number[] = [];
  return {
    fetched,
    isOnline: () => has.online ?? true,
    cachedItem: (id: number) =>
      has.items?.includes(id) ? { id, title: `cached ${id}` } : undefined,
    fetchItem: async (id: number) => {
      fetched.push(id);
      if (!has.live?.includes(id)) throw new Error("network");
      return item(id);
    },
    savedThread: (id: number) =>
      has.saved?.includes(id) ? thread(id) : undefined,
    shownItem: (id: number) =>
      has.shown?.includes(id) ? { id, title: `shown ${id}` } : undefined,
  };
}
const titles = (stories: HNItem[]) => stories.map((s) => s.title);

describe("resolveBookmarkedStories", () => {
  it("offline, shows the saved threads without touching the network", async () => {
    const from = sources({ online: false, items: [1], saved: [2, 1] });
    const stories = await resolveBookmarkedStories([1, 2, 3], from);
    assert.deepEqual(titles(stories), ["cached 1", "saved 2"]);
    assert.deepEqual(from.fetched, []);
    assert.equal("comments" in stories[1], false);
    assert.equal(stories[1].type, "story");
  });

  it("online, prefers the live item and falls back to the saved thread", async () => {
    const from = sources({ live: [1], saved: [1, 2] });
    assert.deepEqual(titles(await resolveBookmarkedStories([1, 2], from)), [
      "live 1",
      "saved 2",
    ]);
  });

  it("offline, keeps the cards on screen that have no saved thread", async () => {
    const from = sources({ online: false, saved: [1], shown: [1, 2] });
    assert.deepEqual(titles(await resolveBookmarkedStories([1, 2], from)), [
      "saved 1",
      "shown 2",
    ]);
  });

  it("fails when there are bookmarks but none resolved", async () => {
    await assert.rejects(resolveBookmarkedStories([1], sources({})));
    await assert.rejects(
      resolveBookmarkedStories([1, 2], sources({ online: false }))
    );
    assert.deepEqual(
      await resolveBookmarkedStories([], sources({ online: false })),
      []
    );
  });
});
