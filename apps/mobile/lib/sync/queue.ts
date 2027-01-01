/** One sync step at a time: runs and base resets share this queue. No React Native. */

let queue: Promise<unknown> = Promise.resolve();

export function enqueueSync<T>(task: () => Promise<T>): Promise<T> {
  const run = queue.then(task);
  queue = run.catch(() => {});
  return run;
}
