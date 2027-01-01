import AsyncStorage from "@react-native-async-storage/async-storage";

/**
 * Backs the AsyncStorage the app's stores import with a Map per device, so the
 * real stores, settings and sync adapters run in node. `selectDevice` picks the device
 * whose storage every call goes to.
 */
export type DeviceStorage = Map<string, string>;

let active: DeviceStorage = new Map();

export function selectDevice(storage: DeviceStorage): void {
  active = storage;
}

Object.assign(AsyncStorage, {
  getItem: async (key: string) => active.get(key) ?? null,
  setItem: async (key: string, value: string) => void active.set(key, value),
  removeItem: async (key: string) => void active.delete(key),
  multiRemove: async (keys: readonly string[]) =>
    keys.forEach((key) => active.delete(key)),
});
