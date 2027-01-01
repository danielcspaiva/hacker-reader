/**
 * A persisted JSON array of records, behind a key-value storage.
 *
 * Reads and writes throw on any storage or parse failure and never report:
 * callers (hooks) report once. A failed read must not turn into a write of
 * `[]`, which would wipe the user's saved list, so `update` propagates the read
 * failure instead of falling back to an empty list.
 */

/** The slice of AsyncStorage the store needs (also trivial to fake in tests). */
export interface KeyValueStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

type WriteListener = (storageKey: string) => void;
const writeListeners = new Set<WriteListener>();

/**
 * Calls `listener` with the storage key after any store writes or clears.
 * iCloud sync uses it to notice local changes without touching each write path.
 */
export function subscribeToStoreWrites(listener: WriteListener): () => void {
  writeListeners.add(listener);
  return () => {
    writeListeners.delete(listener);
  };
}

function notifyWrite(storageKey: string) {
  for (const listener of writeListeners) {
    try {
      listener(storageKey);
    } catch {
      // A listener must never fail a store write.
    }
  }
}

export interface JsonListStore<T> {
  /** Current records; malformed entries are dropped. Throws if storage fails or the JSON is corrupt. */
  read(): Promise<T[]>;
  /** Serialized read-modify-write. Returns the list that was written. */
  update(change: (items: T[]) => T[]): Promise<T[]>;
  /** Empties the list, queued behind any update still running. */
  clear(): Promise<void>;
}

export function createJsonListStore<T>({
  key,
  guard,
  storage,
}: {
  key: string;
  guard: (value: unknown) => value is T;
  storage: KeyValueStorage;
}): JsonListStore<T> {
  async function read(): Promise<T[]> {
    const json = await storage.getItem(key);
    if (!json) return [];
    // Validate at the boundary: drop entries from an older or malformed shape.
    const parsed: unknown = JSON.parse(json);
    return Array.isArray(parsed) ? parsed.filter(guard) : [];
  }

  // Writes queue behind each other so two quick taps can't lose an update, and
  // an update already running can't bring a cleared list back.
  let queue: Promise<unknown> = Promise.resolve();

  function enqueue<R>(write: () => Promise<R>): Promise<R> {
    const run = queue.then(async () => {
      const result = await write();
      notifyWrite(key);
      return result;
    });
    queue = run.catch(() => {});
    return run;
  }

  return {
    read,
    update: (change) =>
      enqueue(async () => {
        const next = change(await read());
        await storage.setItem(key, JSON.stringify(next));
        return next;
      }),
    clear: () => enqueue(() => storage.removeItem(key)),
  };
}
