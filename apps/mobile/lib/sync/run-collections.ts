/**
 * One pass over the synced collections. Pure: the context and the error report
 * are injected, so it is tested in node. A failing collection is reported and
 * skipped so the others still sync.
 */

import type { CollectionId, SyncedCollection } from "./collections";
import type { CollectionSyncResult, SyncContext } from "./engine";

export interface SyncRunResult {
  /** Collections whose local list changed because of iCloud. */
  changed: CollectionId[];
  /** Collections now in step with iCloud; 0 means the whole run failed. */
  synced: number;
  pulled: number;
  removed: number;
  pushed: number;
  trimmed: number;
  /** Collections whose sync threw, or whose iCloud copy was unusable. */
  problems: number;
}

export async function runCollections(
  collections: readonly Pick<SyncedCollection, "id" | "run">[],
  context: SyncContext,
  report: (error: unknown, context: Record<string, string | null>) => void
): Promise<SyncRunResult> {
  const result: SyncRunResult = {
    changed: [],
    synced: 0,
    pulled: 0,
    removed: 0,
    pushed: 0,
    trimmed: 0,
    problems: 0,
  };

  for (const collection of collections) {
    let outcome: CollectionSyncResult;
    try {
      outcome = await collection.run(context);
    } catch (error) {
      result.problems += 1;
      report(error, { operation: "icloudSync", collection: collection.id });
      continue;
    }
    if (outcome.remoteProblem) {
      result.problems += 1;
      report(
        new Error(`iCloud sync: ${outcome.remoteProblem} remote document`),
        {
          operation: "icloudSync.remote",
          collection: collection.id,
          detail: outcome.remoteProblemDetail ?? null,
        }
      );
    }
    // A corrupt document was replaced by ours; an unsupported one was left alone.
    if (outcome.remoteProblem !== "unsupported") result.synced += 1;
    if (outcome.pulled > 0 || outcome.removed > 0)
      result.changed.push(collection.id);
    result.pulled += outcome.pulled;
    result.removed += outcome.removed;
    result.pushed += outcome.pushed;
    result.trimmed += outcome.trimmed;
  }
  return result;
}
