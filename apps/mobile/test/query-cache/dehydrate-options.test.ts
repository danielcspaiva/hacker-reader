import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";

import {
  dehydrate,
  hydrate,
  onlineManager,
  QueryClient,
  QueryObserver,
} from "@tanstack/react-query";

import { hnKeys } from "@/lib/hn/read/keys";
import {
  createDehydrateOptions,
  serializePersistedClient,
} from "@/lib/query-cache/dehydrate-options";
import { localQueryOptions } from "@/lib/query-cache/local-query";
import { PERSIST_BUSTER } from "@/lib/query-cache/persist-policy";

const clients: QueryClient[] = [];
function createClient() {
  const client = new QueryClient();
  clients.push(client);
  return client;
}
afterEach(() => {
  onlineManager.setOnline(true);
  for (const client of clients.splice(0)) client.clear();
});

/** What a relaunch finds: the disk JSON restored into a new client. */
function relaunch(client: QueryClient) {
  const disk = serializePersistedClient({
    timestamp: 0,
    buster: PERSIST_BUSTER,
    clientState: dehydrate(client, createDehydrateOptions(client)),
  });
  const next = createClient();
  hydrate(next, JSON.parse(disk).clientState);
  return next;
}
const saves = (client: QueryClient, id: number) =>
  relaunch(client).getQueryData(hnKeys.story(id)) !== undefined;

/** 30 threads; 1 was fetched first, 30 last. */
function withThreads() {
  const client = createClient();
  for (let id = 1; id <= 30; id++) {
    client.setQueryData(hnKeys.story(id), { id }, { updatedAt: id });
  }
  return client;
}

describe("the saved cache", () => {
  it("keeps every thread while the bookmark ids haven't loaded", () => {
    const client = withThreads();
    assert.equal(saves(client, 1), true);
    client.setQueryData(hnKeys.bookmarks(), []);
    assert.equal(saves(client, 1), false);
    client.setQueryData(hnKeys.bookmarks(), [1]);
    assert.equal(saves(client, 1), true);
  });

  it("keeps an opened story over ones prefetched later by scrolling", () => {
    const client = withThreads();
    client.setQueryData(hnKeys.bookmarks(), []);
    client.setQueryData(hnKeys.readStories(), [
      { id: 2, readAt: 5, commentCount: 0 },
    ]);
    assert.equal(saves(client, 2), true);
    assert.equal(saves(client, 30), true);
    assert.equal(saves(client, 11), false);
  });

  it("keeps a feed whose refetch failed, ready to refetch", async () => {
    const client = createClient();
    const key = hnKeys.stories("top");
    client.setQueryData(key, ["saved"], { updatedAt: 7 });
    await client.prefetchQuery({
      queryKey: key,
      queryFn: () => Promise.reject(new Error("network")),
      retry: false,
    });
    assert.equal(client.getQueryState(key)?.status, "error");

    const state = relaunch(client).getQueryState(key);
    assert.deepEqual(state?.data, ["saved"]);
    assert.equal(state?.status, "success");
    assert.equal(state?.error, null);
    assert.equal(state?.dataUpdatedAt, 7);
  });

  it("never saves a mutation, paused or not", () => {
    const client = createClient();
    onlineManager.setOnline(false);
    const mutation = client.getMutationCache().build(client, {
      mutationFn: async (text: string) => text,
    });
    void mutation.execute("my comment");
    return Promise.resolve().then(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
      assert.equal(mutation.state.isPaused, true);
      assert.deepEqual(
        dehydrate(client, createDehydrateOptions(client)).mutations,
        []
      );
    });
  });
});

describe("localQueryOptions", () => {
  it("reads on-device storage while offline", async () => {
    const client = createClient();
    onlineManager.setOnline(false);
    const observer = new QueryObserver(client, {
      queryKey: hnKeys.votes(),
      queryFn: async () => [7],
      ...localQueryOptions,
    });
    const unsubscribe = observer.subscribe(() => {});
    await new Promise((resolve) => setTimeout(resolve, 5));
    assert.deepEqual(observer.getCurrentResult().data, [7]);
    unsubscribe();
  });
});
