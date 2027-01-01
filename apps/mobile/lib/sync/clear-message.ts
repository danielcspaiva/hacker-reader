/** The "clear every bookmark" dialog copy. With sync on, clearing reaches every device. */
export function clearBookmarksDialog(count: number, isSyncing: boolean) {
  return {
    title: `Remove ${count} ${count === 1 ? "bookmark" : "bookmarks"}?`,
    message: `This removes every saved story from ${
      isSyncing ? "all your devices that sync with iCloud" : "this device"
    }. It can't be undone.`,
    confirmLabel: "Remove All",
  };
}
