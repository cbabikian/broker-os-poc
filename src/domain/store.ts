import { useSyncExternalStore } from "react";
import { setTemplateOverrides } from "./onboarding";
import { setAccessMirror, setReviewGrants } from "./permissions";
import { accessMirror } from "./access";
import { setAiHidden } from "./aiVisibility";
import { buildSeed } from "./seed";
import type { AppData, ClientContext } from "./types";

/**
 * One store for the whole POC. Plain module state + useSyncExternalStore, persisted to
 * localStorage (per viewer). Server render and first client render use the seed so
 * hydration matches; stored state is loaded right after mount.
 */
export interface Session {
  actorId: string;
  client: ClientContext;
  /** Evidence mode: show trace tags on every traced feature. */
  trace?: boolean;
  /** Demo: hide every AI surface (Dan, 2026-11-11). */
  aiHidden?: boolean;
  /** Home banners this viewer hid, with when. */
  hiddenPromos?: Record<string, string>;
  /** Banners this viewer was already counted for today (one impression per viewer per day). */
  seenPromos?: Record<string, string>;
  /** Phase 7: the guided walk in progress (coach bar) and the step on screen (1-based). */
  walk?: { id: string; step: number };
  /** Phase 7: show the frozen earlier phases (v1-v3) in the top bar. Off by default (the word check). */
  showEarlierPhases?: boolean;
}
export interface State {
  data: AppData;
  session: Session;
}

const KEY = "brokeros-poc-v2";
const initial = (): State => ({
  data: buildSeed(),
  // Phase 5: the shell opens on "View all" (every client the person belongs to), not on one client.
  session: { actorId: "priya", client: "all" },
});

let state: State = initial();
setTemplateOverrides(state.data.onbTemplate);
setReviewGrants(state.data.settings.reviewRights);
  setAiHidden(state.session.aiHidden);
  setAccessMirror(accessMirror(state.data));
let hydrated = false;
// Pages are client-rendered (router defaultSsr: false), so load saved state immediately.
if (typeof window !== "undefined") queueMicrotask(() => hydrateFromStorage());
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* storage blocked: state lives for this tab only */
  }
}

export function hydrateFromStorage() {
  if (hydrated || typeof window === "undefined") return;
  hydrated = true;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as State;
      if (parsed?.data?.version === state.data.version) {
        state = parsed;
        setTemplateOverrides(state.data.onbTemplate);
  setReviewGrants(state.data.settings.reviewRights);
  setAiHidden(state.session.aiHidden);
  setAccessMirror(accessMirror(state.data));
        emit();
      }
    }
  } catch {
    /* ignore corrupt storage */
  }
}

export const getState = () => state;

/** Mutate a deep copy and publish it. */
export function update(fn: (draft: State) => void) {
  const draft = structuredClone(state);
  fn(draft);
  state = draft;
  setTemplateOverrides(state.data.onbTemplate);
  setReviewGrants(state.data.settings.reviewRights);
  setAiHidden(state.session.aiHidden);
  setAccessMirror(accessMirror(state.data));
  persist();
  emit();
}

/** Phase 7: the guided walk's Back and Restore put a whole snapshot (data + session) back. */
export function restoreState(next: State) {
  state = next;
  setTemplateOverrides(state.data.onbTemplate);
  setReviewGrants(state.data.settings.reviewRights);
  setAiHidden(state.session.aiHidden);
  setAccessMirror(accessMirror(state.data));
  persist();
  emit();
}

export function resetDemo() {
  const session = state.session;
  state = { ...initial(), session };
  // Phase 5: the signed-in account follows the persona that stays in view.
  const acc = state.data.lwa?.accounts.find((a) => a.personId === session.actorId);
  if (state.data.lwa) state.data.lwa.session = acc ? { lwaId: acc.id, via: "persona", at: state.data.now } : null;
  setTemplateOverrides(state.data.onbTemplate);
  setReviewGrants(state.data.settings.reviewRights);
  setAiHidden(state.session.aiHidden);
  setAccessMirror(accessMirror(state.data));
  persist();
  emit();
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function useStore<T>(select: (s: State) => T): T {
  return useSyncExternalStore(
    subscribe,
    () => select(state),
    () => select(state),
  );
}

export const useData = () => useStore((s) => s.data);
export const useSession = () => useStore((s) => s.session);
export const useActor = () =>
  useStore((s) => s.data.people.find((p) => p.id === s.session.actorId) ?? s.data.people[0]!);
