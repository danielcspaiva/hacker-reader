/**
 * Jump targets between top-level (depth 0) comments. `depths` is the depth of
 * every row in the list; `currentIndex` is the row being read, or -1 while the
 * story header is. Both return a row index, or undefined when there is nowhere
 * to go.
 */

/**
 * The row being read: the last one whose top edge is at or above `line`, or -1
 * when they all start below it. `rowTop` returns undefined for an unknown row.
 */
export function rowAtLine(
  rowCount: number,
  line: number,
  rowTop: (index: number) => number | undefined
): number {
  let next = 0;
  while (next < rowCount && (rowTop(next) ?? Infinity) <= line) next++;
  return next - 1;
}

/** The first top-level comment below the current row. */
export function nextTopLevelIndex(
  depths: readonly number[],
  currentIndex: number
): number | undefined {
  for (let i = Math.max(currentIndex + 1, 0); i < depths.length; i++) {
    if (depths[i] === 0) return i;
  }
  return undefined;
}

/**
 * The top-level comment before the current one. Sitting inside a thread
 * (on a reply), it goes to the start of that thread first.
 */
export function previousTopLevelIndex(
  depths: readonly number[],
  currentIndex: number
): number | undefined {
  if (currentIndex < 0) return undefined;
  const start = Math.min(currentIndex, depths.length - 1);
  // A reply row belongs to the thread that started above it.
  const from = depths[start] === 0 ? start - 1 : start;
  for (let i = from; i >= 0; i--) {
    if (depths[i] === 0) return i;
  }
  return undefined;
}

/** Whether there are enough top-level comments for the jump control. */
export function hasThreadsToJump(depths: readonly number[]): boolean {
  let count = 0;
  for (const depth of depths) {
    if (depth === 0 && ++count >= 2) return true;
  }
  return false;
}
