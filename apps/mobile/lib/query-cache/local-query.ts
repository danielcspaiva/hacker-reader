/**
 * Options for queries that only read on-device storage. React Query pauses a
 * query while the device is offline unless told the network is not involved.
 */
export const localQueryOptions = {
  networkMode: "always",
  retry: false,
} as const;
