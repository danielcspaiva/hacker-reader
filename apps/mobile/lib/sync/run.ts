/** Runs one iCloud sync over every collection. Runs are serialized. */

import AsyncStorage from "@react-native-async-storage/async-storage";

import { reportError } from "@/lib/observability/report-error";
import { ICloudKVModule } from "@/modules/icloud-kv";

import { SYNCED_COLLECTIONS } from "./collections";
import { DEFAULT_DOCUMENT_BUDGET_BYTES } from "./engine";
import { enqueueSync } from "./queue";
import { runCollections, type SyncRunResult } from "./run-collections";
import { getICloudSyncPreference, setLastSyncedAt } from "./settings";

export interface SyncRunOptions {
  /** Shrinks the documents after iCloud reported a quota violation. */
  shrink?: boolean;
}

/** Resolves to null when the iCloud module is missing or sync was turned off. */
export function runICloudSync(
  options: SyncRunOptions = {}
): Promise<SyncRunResult | null> {
  return enqueueSync(() => runOnce(options));
}

async function runOnce(options: SyncRunOptions): Promise<SyncRunResult | null> {
  if (!ICloudKVModule.isAvailable()) return null;
  // Read again here: the switch may have gone off while this run was queued.
  if ((await getICloudSyncPreference()) === false) return null;

  // Pull what iCloud has before merging, and push what we wrote afterwards.
  ICloudKVModule.synchronize();

  const result = await runCollections(
    SYNCED_COLLECTIONS,
    {
      cloud: ICloudKVModule,
      storage: AsyncStorage,
      now: Date.now,
      budgetBytes: options.shrink
        ? DEFAULT_DOCUMENT_BUDGET_BYTES / 4
        : DEFAULT_DOCUMENT_BUDGET_BYTES,
    },
    reportError
  );

  ICloudKVModule.synchronize();
  if (result.synced > 0) await setLastSyncedAt(Date.now());
  return result;
}
