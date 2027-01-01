/** Away for less than this, coming back leaves the screen as it was. */
export const MIN_BACKGROUND_MS = 10 * 60 * 1000;

/**
 * Turns app state changes into "the user is back" refreshes. Only "background"
 * starts the clock: "inactive" is a glance at Control Center or a system sheet.
 */
export function createForegroundRefresh(
  refresh: () => void,
  now: () => number = Date.now
): (state: string) => void {
  let backgroundedAt: number | null = null;
  return (state) => {
    if (state === "background") {
      backgroundedAt = now();
    } else if (state === "active" && backgroundedAt !== null) {
      const away = now() - backgroundedAt;
      backgroundedAt = null;
      if (away >= MIN_BACKGROUND_MS) refresh();
    }
  };
}
