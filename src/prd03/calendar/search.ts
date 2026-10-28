import type { CalSearch } from "./CalendarPage";

export const CALENDAR_VIEWS = ["month", "week", "day", "agenda"] as const;
const str = (v: unknown) => typeof v === "string" && v ? v : undefined;
const date = (v: unknown) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(new Date(v).getTime()) ? v : undefined;
const one = <T extends string>(v: unknown, choices: readonly T[]): T | undefined => choices.find((x) => x === v);
export function validateCalendarSearch(s: Record<string, unknown>): CalSearch {
  return {
    view: one(s["view"], CALENDAR_VIEWS), date: date(s["date"]),
    cals: typeof s["cals"] === "string" ? s["cals"] : undefined,
    sources: typeof s["sources"] === "string" ? s["sources"] : undefined,
    cancelled: s["cancelled"] === true || s["cancelled"] === "true" || s["cancelled"] === "1" ? true : undefined,
    q: str(s["q"]), source: str(s["source"]),
    status: one(s["status"], ["upcoming", "past", "cancelled", "drafts"]),
    rsvp: one(s["rsvp"], ["needs_response", "going", "maybe", "declined", "not_eligible"]),
    from: date(s["from"]), to: date(s["to"]),
  };
}
export const serializeFrom = (search: object, origin: "/" | "/calendar" | "/calendar/events" | "/calendar/manage" = "/calendar") =>
  new URLSearchParams([...Object.entries(search).filter(([, v]) => v !== undefined && v !== "").map(([k, v]): [string, string] => [k, String(v)]), ["_origin", origin]]).toString();

export const parseFrom = (from?: string): CalSearch => validateCalendarSearch(Object.fromEntries(new URLSearchParams(from ?? "")));
export function backOptions(from?: string) {
  const s = new URLSearchParams(from ?? "");
  const origin = s.get("_origin");
  if (origin === "/") return { to: "/" as const };
  if (origin === "/calendar/manage") return { to: "/calendar/manage" as const, search: {
    tab: one(s.get("tab"), ["upcoming", "drafts", "past", "cancelled"]),
    q: str(s.get("q")), cat: str(s.get("cat")), owner: str(s.get("owner")),
    status: str(s.get("status")), from: date(s.get("from")), to: date(s.get("to")),
    sort: str(s.get("sort")), dir: one(s.get("dir"), ["desc"]),
  } };
  return { to: origin === "/calendar/events" ? "/calendar/events" as const : "/calendar" as const, search: parseFrom(from) };
}