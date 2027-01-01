import { focusManager } from "@tanstack/react-query";
import { AppState } from "react-native";

import { createForegroundRefresh } from "./focus-refresh";

/**
 * React Native has no window focus, so `refetchOnWindowFocus` needs the app
 * state. Never reports "unfocused": that would pause retries in the background.
 */
export function setupFocusManager(): void {
  focusManager.setEventListener((onFocus) => {
    const subscription = AppState.addEventListener(
      "change",
      createForegroundRefresh(() => onFocus())
    );
    return () => subscription.remove();
  });
}
