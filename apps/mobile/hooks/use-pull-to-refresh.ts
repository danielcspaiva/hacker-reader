import { useState } from "react";

import { useIsOffline } from "@/hooks/use-is-offline";

/**
 * Refresh state for the user's own pull. Background refetches must not drive
 * the spinner: on iOS that pushes the whole list down. Offline the refetch only
 * waits for the network, so a pull then lets go at once and stays quiet when
 * the connection returns.
 */
export function usePullToRefresh<T>(refetch: () => Promise<T>) {
  const [pulled, setPulled] = useState(false);
  const isOffline = useIsOffline();

  const onRefresh = () => {
    setPulled(!isOffline);
    void refetch().finally(() => setPulled(false));
  };

  return { refreshing: pulled && !isOffline, onRefresh };
}
