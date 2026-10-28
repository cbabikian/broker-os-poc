import type { CalendarEvent, EventException, Occurrence, Recurrence } from "../types";
import { addDays, startOfDay } from "../dates";

const DAY = 86400000;
const dayDiff = (a: Date, b: Date) => Math.round((startOfDay(b).getTime() - startOfDay(a).getTime()) / DAY);
const ordinal = (d: Date) => Math.ceil(d.getDate() / 7);
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

function matches(rule: Recurrence, first: Date, d: Date) {
  const diff = dayDiff(first, d);
  if (diff < 0) return false;
  const days = rule.byWeekday?.length ? rule.byWeekday : [first.getDay()];
  switch (rule.freq) {
    case "daily": return true;
    case "weekly": return days.includes(d.getDay());
    case "biweekly": {
      const weeks = Math.floor((diff + first.getDay()) / 7);
      return days.includes(d.getDay()) && weeks % 2 === 0;
    }
    case "monthly":
      // With byWeekday: same weekday ordinal as the first date (e.g. "first Friday"). Otherwise same day of month.
      if (rule.byMonthDay) return d.getDate() === rule.byMonthDay;
      return rule.byWeekday?.length ? days.includes(d.getDay()) && ordinal(d) === (rule.bySetPos ?? ordinal(first)) : d.getDate() === first.getDate();
  }
}

type Expandable = Pick<CalendarEvent, "id" | "startAt" | "endAt" | "recurrence"> & Partial<Pick<CalendarEvent, "exceptions" | "cancelledFrom">>;
const SHIFT = 62 * DAY;

/**
 * Occurrences of an event that overlap [rangeStart, rangeEnd), with series exceptions applied:
 * modified dates carry their overrides (and may move), cancelled dates are flagged, not removed.
 */
export function expandOccurrences(event: Expandable, rangeStart: Date, rangeEnd: Date): Occurrence[] {
  const exs = event.exceptions ?? [];
  const cf = event.cancelledFrom;
  if (!exs.length && !cf) return expandRaw(event, rangeStart, rangeEnd);
  // Widen the raw window so occurrences moved into the range by an override are still found.
  const raw = expandRaw(event, new Date(rangeStart.getTime() - SHIFT), new Date(rangeEnd.getTime() + SHIFT));
  return raw.map((o) => applyException(o, exs.find((x) => x.occurrenceDate === o.occurrenceDate), cf))
    .filter((o) => new Date(o.startAt) < rangeEnd && new Date(o.endAt) > rangeStart);
}

function applyException(o: Occurrence, ex: EventException | undefined, cf: CalendarEvent["cancelledFrom"]): Occurrence {
  let out = o;
  if (ex?.overrides && Object.keys(ex.overrides).length) {
    out = { ...out, modified: true, overrides: ex.overrides, startAt: ex.overrides.startAt ?? o.startAt, endAt: ex.overrides.endAt ?? o.endAt };
  }
  if (ex?.rescheduledAt) out = { ...out, rescheduledAt: ex.rescheduledAt };
  if (ex?.type === "cancelled") out = { ...out, cancelled: true, cancelReason: ex.reason ?? "" };
  else if (cf && o.occurrenceDate >= cf.date) out = { ...out, cancelled: true, cancelReason: cf.reason };
  return out;
}

/** The event as it looks on one occurrence: overrides applied and status "cancelled" when that date is cancelled. */
export function effectiveEvent(e: CalendarEvent, occ: Occurrence): CalendarEvent {
  const o = occ.overrides ?? {};
  return {
    ...e,
    ...(o.title !== undefined ? { title: o.title } : {}),
    ...(o.description !== undefined ? { description: o.description } : {}),
    ...(o.location ? { location: o.location } : {}),
    ...(o.hostPersonId ? { hostPersonId: o.hostPersonId } : {}),
    ...(occ.cancelled && e.status !== "cancelled" ? { status: "cancelled" as const, cancelReason: occ.cancelReason ?? "" } : {}),
  };
}

/** Occurrences from the rule alone, ignoring exceptions (used for series math). */
export function expandRaw(event: Pick<CalendarEvent, "id" | "startAt" | "endAt" | "recurrence">, rangeStart: Date, rangeEnd: Date): Occurrence[] {
  const start = new Date(event.startAt);
  const duration = new Date(event.endAt).getTime() - start.getTime();
  const make = (s: Date): Occurrence => ({ eventId: event.id, occurrenceDate: ymd(s), startAt: s.toISOString(), endAt: new Date(s.getTime() + duration).toISOString() });
  const overlaps = (s: Date) => s.getTime() < rangeEnd.getTime() && s.getTime() + duration > rangeStart.getTime();

  const rule = event.recurrence;
  if (!rule) return overlaps(start) ? [make(start)] : [];

  const until = rule.until ? new Date(rule.until) : null;
  const out: Occurrence[] = [];
  let n = 0;
  for (let i = 0; i < 1500; i++) {
    const day = addDays(startOfDay(start), i);
    if (day.getTime() >= rangeEnd.getTime()) break;
    if (until && day.getTime() > until.getTime()) break;
    if (!matches(rule, start, day)) continue;
    n++;
    if (rule.count && n > rule.count) break;
    const s = new Date(day); s.setHours(start.getHours(), start.getMinutes(), 0, 0);
    if (overlaps(s)) out.push(make(s));
  }
  return out;
}

const WD = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const NTH = ["1st", "2nd", "3rd", "4th", "5th"];
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const list = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
const isWeekdays = (d?: number[]) => !!d && d.length === 5 && [1, 2, 3, 4, 5].every((x) => d.includes(x));

/** Plain-language rule, e.g. "Every Monday and Wednesday until Oct 28" or "Monthly on the 2nd Thursday". */
export function describeRecurrence(rule: Recurrence, start: Date): string {
  const days = (rule.byWeekday?.length ? [...rule.byWeekday].sort() : [start.getDay()]).map((d) => WD[d]!);
  let base: string;
  if (rule.freq === "daily") base = "Every day";
  else if (rule.freq === "weekly") base = isWeekdays(rule.byWeekday) ? "Every weekday" : `Every ${list(days)}`;
  else if (rule.freq === "biweekly") base = `Every other ${list(days)}`;
  else if (rule.byMonthDay) base = `Monthly on day ${rule.byMonthDay}`;
  else if (rule.byWeekday?.length) base = `Monthly on the ${NTH[(rule.bySetPos ?? ordinal(start)) - 1]} ${days[0]}`;
  else base = `Monthly on day ${start.getDate()}`;
  if (rule.until) { const u = new Date(rule.until); return `${base} until ${MON[u.getMonth()]} ${u.getDate()}`; }
  if (rule.count) return `${base}, ${rule.count} times`;
  return base;
}
export const weekdayOrdinal = ordinal;
