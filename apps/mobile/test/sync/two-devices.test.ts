import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";

import AsyncStorage from "@react-native-async-storage/async-storage";

import {
  addBookmark,
  clearBookmarks,
  getBookmarkIds,
} from "@/lib/hn/local/bookmarks";
import { addMute, getMutes } from "@/lib/hn/local/mutes";
import { SYNCED_COLLECTIONS } from "@/lib/sync/collections";
import { enqueueSync } from "@/lib/sync/queue";
import { runCollections } from "@/lib/sync/run-collections";
import {
  getICloudSyncPreference,
  setICloudSyncPreference,
} from "@/lib/sync/settings";

import { type DeviceStorage, selectDevice } from "../fake-async-storage";

/** The real stores and settings on two devices sharing one fake iCloud. */
describe("two devices", () => {
  let cloud: Map<string, string>;
  let iPhone: DeviceStorage;
  let iPad: DeviceStorage;
  let now: number;

  beforeEach(() => {
    cloud = new Map();
    iPhone = new Map();
    iPad = new Map();
    now = Date.now();
  });

  const sync = async (device: DeviceStorage) => {
    selectDevice(device);
    now += 1_000;
    return enqueueSync(() =>
      runCollections(
        SYNCED_COLLECTIONS,
        {
          cloud: {
            getString: (key) => cloud.get(key) ?? null,
            setString: (key, value) => void cloud.set(key, value),
          },
          storage: AsyncStorage,
          now: () => now,
        },
        (error) => assert.fail(String(error))
      )
    );
  };
  const bookmarksOn = async (device: DeviceStorage) => {
    selectDevice(device);
    return (await getBookmarkIds()).sort();
  };

  it("turning sync off, clearing, and turning it on restores instead of deleting everywhere", async () => {
    selectDevice(iPhone);
    await addBookmark(1);
    await addBookmark(2);
    await addMute("keyword", "crypto");
    await sync(iPhone);
    await sync(iPad);
    assert.deepEqual(await bookmarksOn(iPad), [1, 2]);

    selectDevice(iPad);
    await setICloudSyncPreference(false);
    await clearBookmarks();
    await setICloudSyncPreference(true);
    await sync(iPad);
    await sync(iPhone);

    assert.deepEqual(await bookmarksOn(iPad), [1, 2]);
    assert.deepEqual(await bookmarksOn(iPhone), [1, 2]);
    assert.equal((await getMutes()).length, 1);
  });

  it("clearing while sync is on still reaches the other device", async () => {
    selectDevice(iPhone);
    await addBookmark(1);
    await sync(iPhone);
    await sync(iPad);

    selectDevice(iPad);
    await clearBookmarks();
    await sync(iPad);
    await sync(iPhone);
    assert.deepEqual(await bookmarksOn(iPhone), []);
  });

  it("a run in progress cannot save its state over the reset", async () => {
    selectDevice(iPad);
    const baseKey = SYNCED_COLLECTIONS[0].baseKey;
    const running = enqueueSync(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
      await AsyncStorage.setItem(baseKey, "old state");
    });
    await setICloudSyncPreference(true);
    await running;
    assert.equal(iPad.has(baseKey), false);
  });

  it("stays off when the reset fails", async () => {
    selectDevice(iPad);
    await setICloudSyncPreference(false);
    const { multiRemove } = AsyncStorage;
    Object.assign(AsyncStorage, {
      multiRemove: () => Promise.reject(new Error("storage failed")),
    });
    try {
      await assert.rejects(setICloudSyncPreference(true), /storage failed/);
    } finally {
      Object.assign(AsyncStorage, { multiRemove });
    }
    assert.equal(await getICloudSyncPreference(), false);
  });

  it("an unreadable preference is an error, not the default of on", async () => {
    selectDevice(iPad);
    await setICloudSyncPreference(false);
    const { getItem } = AsyncStorage;
    Object.assign(AsyncStorage, {
      getItem: () => Promise.reject(new Error("storage failed")),
    });
    try {
      await assert.rejects(getICloudSyncPreference(), /storage failed/);
    } finally {
      Object.assign(AsyncStorage, { getItem });
    }
  });
});
