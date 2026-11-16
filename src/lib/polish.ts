/**
 * Polished view (Dan, 2026-11-16): one switch that hides everything addressed to the team and not to a viewer:
 * Broker OS chips, evidence tags, Hypothesis chips, prototype notes, the Prototype nav section and, by Dan's choice,
 * the honesty labels too (Simulated, stand-in data, Not built). A small "Prototype" mark stays in the top bar so a
 * screenshot can't pass as a shipped product. Nothing in the data changes: this is display only.
 *
 * Kept outside the domain store on purpose: starting or resetting a guided walk restores the store, and the switch
 * should survive that.
 */
import { useSyncExternalStore } from "react";

const KEY = "brokeros-poc-polished";
let on = false;
const subs = new Set<() => void>();
const apply = () => { if (typeof document !== "undefined") document.documentElement.toggleAttribute("data-polished", on); };

export const isPolished = () => on;
export function setPolished(v: boolean) {
  on = v;
  try { localStorage.setItem(KEY, v ? "1" : "0"); } catch { /* storage blocked */ }
  apply();
  subs.forEach((f) => f());
}
/** Read the saved choice after mount (server render and first client render are unpolished, so hydration matches). */
export function loadPolished() {
  try { const v = localStorage.getItem(KEY) === "1"; if (v !== on) { on = v; subs.forEach((f) => f()); } } catch { /* storage blocked */ }
  apply();
}
export function usePolished() {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => on, () => false);
}

/** Chips that are labels for us, not for a viewer. Matched on the chip's own text. */
export const TEAM_CHIP = /^(Hypothesis|Simulated|Stand-in data|On by default|Not built|Not decided|Pricing not set|Proposed|Prototype only|Design choice|Beta)\b/i;
