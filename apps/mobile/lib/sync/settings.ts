/** iCloud sync preference and status, kept in AsyncStorage (per device, not synced). */

import AsyncStorage from "@react-native-async-storage/async-storage";

import { SYNCED_COLLECTIONS } from "./collections";
import { enqueueSync } from "./queue";

const ENABLED_KEY = "@icloud_sync_enabled";
const LAST_SYNCED_KEY = "@icloud_last_synced";

/**
 * Null when the user never chose: on by default wherever iCloud exists. Throws
 * if storage fails, so a run never starts for someone who switched sync off.
 */
export async function getICloudSyncPreference(): Promise<boolean | null> {
  const value = await AsyncStorage.getItem(ENABLED_KEY);
  return value === null ? null : value === "1";
}

/**
 * Turning sync on starts over from a plain merge: whatever changed while it was
 * off (a cleared list, say) must not read as deletions on every other device.
 * If the reset fails the preference is not saved.
 */
export async function setICloudSyncPreference(enabled: boolean): Promise<void> {
  if (enabled) await resetSyncBases();
  await AsyncStorage.setItem(ENABLED_KEY, enabled ? "1" : "0");
}

export async function getLastSyncedAt(): Promise<number | null> {
  try {
    const value = await AsyncStorage.getItem(LAST_SYNCED_KEY);
    const parsed = value === null ? Number.NaN : Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export async function setLastSyncedAt(at: number): Promise<void> {
  try {
    await AsyncStorage.setItem(LAST_SYNCED_KEY, String(at));
  } catch {
    // Only affects the "last synced" label.
  }
}

/**
 * Forgets the last-synced state of every collection. Needed after an iCloud
 * account change: the old state describes another account's data, and diffing
 * against it would turn items the new account never had into deletions. Queued,
 * so a run already in progress can't save its base after the reset.
 */
export function resetSyncBases(): Promise<void> {
  return enqueueSync(() =>
    AsyncStorage.multiRemove(SYNCED_COLLECTIONS.map(({ baseKey }) => baseKey))
  );
}
