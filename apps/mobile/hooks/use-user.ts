import { useQuery, type FetchStatus } from "@tanstack/react-query";

import { getUser, hnKeys, type HNUser } from "@/lib/hn";

/**
 * Hook for fetching HN user data from the API.
 * Only fetches when a username is provided.
 *
 * @param username - HN username to fetch data for
 * @returns React Query result with user data
 *
 * @example
 * ```tsx
 * function Profile() {
 *   const { username } = useHNAuth();
 *   const { data: user, isLoading } = useUser(username);
 *
 *   if (isLoading) return <Text>Loading...</Text>;
 *   return <Text>{user?.karma} karma</Text>;
 * }
 * ```
 */
export function useUser(username: string | null) {
  return useQuery<HNUser | null>({
    queryKey: hnKeys.user(username),
    queryFn: ({ signal }) => {
      if (!username) {
        throw new Error("Username is required");
      }
      return getUser(username, signal);
    },
    enabled: !!username,
    staleTime: 5 * 60 * 1000, // 5 minutes
    gcTime: 10 * 60 * 1000, // 10 minutes
  });
}

/**
 * What a profile screen can say. Only a successful `null` means the user is
 * missing, and HN answers that for accounts without public activity too.
 */
export function profileStatus({
  data,
  isError,
  fetchStatus,
}: {
  data: HNUser | null | undefined;
  isError: boolean;
  fetchStatus: FetchStatus;
}): "ready" | "missing" | "offline" | "loading" | "error" {
  if (data) return "ready";
  if (data === null) return "missing";
  if (fetchStatus === "paused") return "offline";
  // Idle counts as loading: the saved cache is still being restored.
  return isError ? "error" : "loading";
}
