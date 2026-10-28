import { useSyncExternalStore } from "react";
import { RESOURCES_VERSION, seedResources, seedShifts, withResourceHours, withOpenRules, withShiftRules, additionalShiftSeeds, upgradeSeedDescriptions } from "./seed";
import type { ResourcesData } from "./types";

export const RESOURCES_KEY = "bos.prd03.resources";
type StoragePort = Pick<Storage, "getItem" | "setItem" | "removeItem">;
const listeners = new Set<() => void>();
let data: ResourcesData | null = null;
let loaded = false;
const serverData = seedResources();
const browserStorage = () => typeof window === "undefined" ? null : window.localStorage;
/** Only this key is read/reseeded. Existing event data is never touched. */
export function readResources(storage: StoragePort): ResourcesData {
  try {
    const parsed = JSON.parse(storage.getItem(RESOURCES_KEY) ?? "null") as ResourcesData | null;
    if (parsed && Array.isArray(parsed.resources) && Array.isArray(parsed.reservations)) {
      if (parsed.version === RESOURCES_VERSION && Array.isArray(parsed.shifts)) return parsed;
      if (parsed.version === 6 && Array.isArray(parsed.shifts)) {
        const migrated = { ...parsed, version: RESOURCES_VERSION, resources: upgradeSeedDescriptions(parsed.resources) };
        storage.setItem(RESOURCES_KEY, JSON.stringify(migrated));
        return migrated;
      }
      // Add slots to the previous resource version without replacing catalog edits or bookings.
      // v5 -> v6: every existing slot is marked published; nothing else changes.
      if (parsed.version === 5 && Array.isArray(parsed.shifts)) {
        const migrated = { ...parsed, version: RESOURCES_VERSION, resources: upgradeSeedDescriptions(parsed.resources), shifts: parsed.shifts.map((s) => s.status === "draft" || !s.status ? { ...s, status: "active" as const } : s) };
        storage.setItem(RESOURCES_KEY, JSON.stringify(migrated));
        return migrated;
      }
      if ([1, 2, 3, 4].includes(parsed.version)) {
        const previousSlots = Array.isArray(parsed.shifts) ? parsed.shifts : seedShifts();
        const migrated = { ...parsed, version: RESOURCES_VERSION, resources: upgradeSeedDescriptions(parsed.resources).map((r) => withShiftRules(withOpenRules(withResourceHours(r)))), shifts: [...previousSlots, ...additionalShiftSeeds().filter((s) => !previousSlots.some((old) => old.resourceId === s.resourceId && old.start === s.start))] };
        storage.setItem(RESOURCES_KEY, JSON.stringify(migrated));
        return migrated;
      }
    }
  } catch { /* reseed malformed resource data */ }
  const seed = seedResources();
  storage.setItem(RESOURCES_KEY, JSON.stringify(seed));
  return seed;
}
export function resetResources(storage: StoragePort | null = browserStorage()) {
  storage?.removeItem(RESOURCES_KEY);
  data = storage ? readResources(storage) : seedResources();
  listeners.forEach((l) => l());
}
export function getResourcesData() {
  const storage = browserStorage();
  if (!loaded && storage) {
    loaded = true; data = readResources(storage);
    window.addEventListener("storage", (event) => {
      if (event.key !== RESOURCES_KEY) return;
      data = readResources(storage); listeners.forEach((l) => l());
    });
  }
  return data ?? serverData;
}
const subscribe = (listener: () => void) => { listeners.add(listener); return () => listeners.delete(listener); };
export function updateResources(fn: (d: ResourcesData) => ResourcesData) {
  data = fn(getResourcesData());
  browserStorage()?.setItem(RESOURCES_KEY, JSON.stringify(data));
  listeners.forEach((l) => l());
}
export const useResourcesData = () => useSyncExternalStore(subscribe, getResourcesData, () => serverData);