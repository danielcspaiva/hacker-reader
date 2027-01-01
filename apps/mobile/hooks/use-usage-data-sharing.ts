import { usePostHog } from "posthog-react-native";
import { useEffect, useState } from "react";

import { reportError } from "@/lib/observability/report-error";

/**
 * "Share Usage Data" in Settings: PostHog events and session replay. The SDK
 * persists the choice and keeps replay off on later launches, so there is no
 * copy of it in the app's own storage. Crash reports (Sentry) are separate.
 */
export function useUsageDataSharing() {
  const posthog = usePostHog();
  const [isSharing, setIsSharing] = useState(() => !posthog.optedOut);

  useEffect(() => {
    let mounted = true;
    // Until its storage has loaded the SDK answers with the default, opted in.
    void posthog.ready().then(() => {
      if (mounted) setIsSharing(!posthog.optedOut);
    });
    return () => {
      mounted = false;
    };
  }, [posthog]);

  const setSharing = (share: boolean) => {
    setIsSharing(share);
    (share ? posthog.optIn() : posthog.optOut()).catch((error) =>
      reportError(error, { operation: "setUsageDataSharing", share })
    );
  };

  return { isSharing, setSharing };
}
