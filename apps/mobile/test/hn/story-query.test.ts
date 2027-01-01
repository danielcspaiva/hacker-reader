import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";

import { QueryClient } from "@tanstack/react-query";

import { StoryNotFoundError, storyQueryOptions } from "@/hooks/use-story";
import { HTTPStatusError } from "@/lib/hn/fetch-json";
import type { HNItem } from "@/lib/hn/types";

const originalFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = originalFetch;
});

/** Firebase items by id (null when absent) and one Algolia `/items` answer. */
function serve(
  items: HNItem[],
  algolia: { status: number; children: object[] }
) {
  let calls = 0;
  const fake = async (input: string | URL | Request) => {
    calls++;
    const url = String(input);
    if (url.includes("algolia")) {
      return Response.json(
        { children: algolia.children },
        { status: algolia.status }
      );
    }
    const id = Number(/item\/(\d+)\.json/.exec(url)?.[1]);
    return Response.json(items.find((item) => item.id === id) ?? null);
  };
  globalThis.fetch = fake;
  return () => calls;
}

const story = (kids: number[]): HNItem => ({
  id: 1,
  type: "story",
  by: "pg",
  title: "T",
  time: 1,
  score: 1,
  kids,
});
const hnComment = (id: number): HNItem => ({
  id,
  type: "comment",
  by: "u",
  text: "t",
  time: 1,
});
const algoliaComment = (id: number) => ({
  id,
  author: "u",
  text: "t",
  created_at_i: 1,
  children: [],
});

const load = (id = 1) => {
  const client = new QueryClient();
  return client.fetchQuery({ ...storyQueryOptions(client, id), retryDelay: 1 });
};

describe("storyQueryOptions", () => {
  it("shows comments in HN's ranked order, missing ones included", async () => {
    serve([story([4, 3, 2]), hnComment(4)], {
      status: 200,
      children: [algoliaComment(2), algoliaComment(3)],
    });
    const { comments } = await load();
    assert.deepEqual(
      comments.map((comment) => comment.id),
      [4, 3, 2]
    );
  });

  it("loads a story Algolia has not indexed yet (404) from Firebase", async () => {
    serve([story([2]), hnComment(2)], { status: 404, children: [] });
    const { title, comments } = await load();
    assert.equal(title, "T");
    assert.deepEqual(
      comments.map((comment) => comment.id),
      [2]
    );
  });

  it("is not found, without retries, when HN has no such story", async () => {
    const calls = serve([], { status: 404, children: [] });
    await assert.rejects(load(), StoryNotFoundError);
    assert.equal(calls(), 2);
  });

  it("is not found when the story was deleted", async () => {
    serve([{ id: 1, type: "story", deleted: true }], {
      status: 404,
      children: [],
    });
    await assert.rejects(load(), StoryNotFoundError);
  });

  it("retries other failures twice and keeps their error", async () => {
    const calls = serve([story([])], { status: 503, children: [] });
    await assert.rejects(load(), HTTPStatusError);
    assert.equal(calls(), 6);
  });
});
