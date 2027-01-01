/**
 * Where a list rests at its top. With automatic content insets that is a
 * negative offset, 0 until the list reports one.
 */
export interface RestingTop {
  offset: number;
  /** The insets may have changed (a resize): the next reading replaces it. */
  isStale: boolean;
}

/**
 * Takes in an offset the list was at. After a resize the old top stays until a
 * negative offset arrives: one from further down the list says nothing about
 * the top, and falling back to 0 would leave the first row under the header.
 */
export function recordRestingTop(top: RestingTop, offset: number): RestingTop {
  if (top.isStale) return offset < 0 ? { offset, isStale: false } : top;
  return offset < top.offset ? { offset, isStale: false } : top;
}
