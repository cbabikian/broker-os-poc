import type { CalendarEvent, Occurrence } from "../types";
import { expandOccurrences } from "./recurrence";

const DAYS = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];
const utc = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
/** RFC 5545 line folding at 75 octets (approximated by characters). */
const fold = (line: string) => line.match(/.{1,74}/g)!.join("\r\n ");

export function buildRrule(e: CalendarEvent, fromOcc?: Occurrence): string | null {
  const r = e.recurrence;
  if (!r) return null;
  const start = new Date(e.startAt);
  const days = (r.byWeekday?.length ? r.byWeekday : [start.getDay()]).map((d) => DAYS[d]);
  const parts: string[] = [];
  if (r.freq === "daily") parts.push("FREQ=DAILY");
  else if (r.freq === "weekly" || r.freq === "biweekly") parts.push("FREQ=WEEKLY", ...(r.freq === "biweekly" ? ["INTERVAL=2"] : []), `BYDAY=${days.join(",")}`);
  else parts.push("FREQ=MONTHLY", r.byMonthDay ? `BYMONTHDAY=${r.byMonthDay}` : r.byWeekday?.length ? `BYDAY=${r.bySetPos ?? Math.ceil(start.getDate() / 7)}${days[0]}` : `BYMONTHDAY=${start.getDate()}`);
  if (r.until) parts.push(`UNTIL=${utc(r.until)}`);
  else if (r.count) {
    // When exported from a later occurrence, only the remaining sessions are included.
    const before = fromOcc ? expandOccurrences(e, new Date(e.startAt), new Date(fromOcc.startAt)).length : 0;
    parts.push(`COUNT=${Math.max(1, r.count - before)}`);
  }
  return `RRULE:${parts.join(";")}`;
}

export function buildIcs(e: CalendarEvent, occ: Occurrence | undefined, location: string, now = new Date()): string {
  const startAt = occ?.startAt ?? e.startAt, endAt = occ?.endAt ?? e.endAt;
  const rrule = buildRrule(e, occ);
  const desc = [e.description, e.location.virtualUrl ? `Join online: ${e.location.virtualUrl}` : ""].filter(Boolean).join("\n\n");
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Summit Realty Group//BrokerOS Calendar//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${e.id}@summitrealty.example`,
    `DTSTAMP:${utc(now.toISOString())}`,
    `DTSTART:${utc(startAt)}`,
    `DTEND:${utc(endAt)}`,
    ...(rrule ? [rrule] : []),
    `SUMMARY:${esc(e.title)}`,
    `LOCATION:${esc(location)}`,
    ...(desc ? [`DESCRIPTION:${esc(desc)}`] : []),
    ...(e.status === "cancelled" ? ["STATUS:CANCELLED"] : []),
    "END:VEVENT", "END:VCALENDAR",
  ];
  return lines.map(fold).join("\r\n") + "\r\n";
}

/** Browser-only file download. */
export function downloadFile(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
