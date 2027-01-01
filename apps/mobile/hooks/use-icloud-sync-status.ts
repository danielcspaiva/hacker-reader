/** iCloud sync preference and status for the Settings screen. */

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { useAnalytics } from "@/hooks/use-analytics";
import { AnalyticsEvent } from "@/lib/analytics/posthog-events";
import { AnalyticsProperty } from "@/lib/analytics/posthog-properties";
import { hnKeys } from "@/lib/hn";
import { reportError } from "@/lib/observability/report-error";
import { localQueryOptions } from "@/lib/query-cache/local-query";
import { requestICloudSync } from "@/lib/sync/requests";
import {
  getICloudSyncPreference,
  getLastSyncedAt,
  setICloudSyncPreference,
} from "@/lib/sync/settings";
import { ICloudKVModule } from "@/modules/icloud-kv";

export interface ICloudSyncStatus {
  /** This build can sync (iOS with the native module), signed in to iCloud or not. */
  available: boolean;
  /** The switch: on by default. */
  enabled: boolean;
  lastSyncedAt: number | null;
}

export async function readICloudSyncStatus(): Promise<ICloudSyncStatus> {
  const [preference, lastSyncedAt] = await Promise.all([
    getICloudSyncPreference(),
    getLastSyncedAt(),
  ]);
  return {
    available: ICloudKVModule.isAvailable(),
    enabled: preference ?? true,
    lastSyncedAt,
  };
}

export function useICloudSyncStatus() {
  const queryClient = useQueryClient();
  const analytics = useAnalytics();
  // The Switch snaps back when its value doesn't change in the same render as
  // the tap, which the query cache can't do. Dropped when saving fails.
  const [picked, setPicked] = useState<boolean | null>(null);

  const { data } = useQuery({
    queryKey: hnKeys.icloudSync(),
    queryFn: readICloudSyncStatus,
    staleTime: 0,
    ...localQueryOptions,
  });

  const toggleMutation = useMutation({
    mutationFn: setICloudSyncPreference,
    // In order: turning sync on waits for the reset, and a quick off must win.
    scope: { id: "icloud-sync-preference" },
    onSuccess: (_, enabled) => {
      analytics.track(AnalyticsEvent.ICLOUD_SYNC_TOGGLED, {
        [AnalyticsProperty.SYNC_ENABLED]: enabled,
      });
      void queryClient.invalidateQueries({ queryKey: hnKeys.icloudSync() });
      if (enabled) requestICloudSync();
    },
    onError: (error) => {
      setPicked(null);
      reportError(error, { operation: "icloudSync.toggle" });
    },
  });

  return {
    available: data?.available ?? false,
    enabled: picked ?? data?.enabled ?? false,
    lastSyncedAt: data?.lastSyncedAt ?? null,
    isLoaded: data !== undefined,
    setEnabled: (enabled: boolean) => {
      setPicked(enabled);
      toggleMutation.mutate(enabled);
    },
  };
}
