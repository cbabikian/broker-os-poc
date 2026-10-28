import type { AuditEntry, CalendarEvent, Prd03Data, Rsvp, RsvpStatus } from "../types";
import { addDays, atTime, today } from "../dates";
import { deriveInvitees } from "./rsvp";

/** Deterministic pseudo-random number from a string (stable seed data). */
function hash(s: string) { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; }

const NOTES = ["Running 10 minutes late", "Bringing a new agent", "Will join virtually", "Out showing that afternoon", "Can stay for the first half"];

/**
 * Melissa's own answers. Home's Fall Agent Mixer starts as NOT going (Home's mixerGoing starts false),
 * so Melissa has no Calendar RSVP for "home-mixer" either.
 */
const MELISSA: Record<string, RsvpStatus> = { "home-sales": "going", "home-contract": "going", "q2-town-hall": "going", "monday-sales": "going" };
const SKIP_MELISSA = new Set(["home-mixer", "compliance-refresher", "ce-ethics"]);
/** Capacity examples: exact Going / waitlist counts (Melissa never included). */
const CAPACITY_SEED: Record<string, { going: number; waitlisted: number }> = { "luxury-workshop": { going: 11, waitlisted: 0 }, "photo-masterclass": { going: 10, waitlisted: 3 } };

export function seedRsvps(d: Pick<Prd03Data, "org" | "people" | "roleAssignments" | "events">): Rsvp[] {
  const out: Rsvp[] = [];
  for (const e of d.events) {
    if (e.isPersonal || e.status === "draft") continue;
    const cap = CAPACITY_SEED[e.id];
    if (cap) {
      deriveInvitees(d, e).filter((p) => p.id !== "melissa-davis").slice(0, cap.going + cap.waitlisted).forEach((p, i) => out.push({
        id: `rsvp-${e.id}-${p.id}`, eventId: e.id, occurrenceDate: null, personId: p.id, status: i < cap.going ? "going" : "waitlisted",
        // Waitlist order is by response time: later index = later response.
        respondedAt: atTime(addDays(today(), -6 + Math.floor(i / 3)), 8 + (i % 3) * 2).toISOString(),
      }));
      continue;
    }
    for (const p of deriveInvitees(d, e)) {
      let status: RsvpStatus | undefined;
      if (p.id === "melissa-davis") { if (SKIP_MELISSA.has(e.id)) continue; status = MELISSA[e.id]; }
      else {
        const x = hash(`${e.id}:${p.id}`);
        // Low response on purpose (Manage events "needs attention" example).
        if (e.id === "fair-housing-metro" && x >= 0.3) continue;
        status = x < 0.45 ? "going" : x < 0.58 ? "maybe" : x < 0.68 ? "declined" : undefined;
      }
      if (!status) continue;
      const n = hash(`note:${e.id}:${p.id}`);
      out.push({
        id: `rsvp-${e.id}-${p.id}`, eventId: e.id, occurrenceDate: null, personId: p.id, status,
        ...(n < 0.15 ? { note: NOTES[Math.floor(n * 100) % NOTES.length] } : {}),
        respondedAt: atTime(addDays(today(), -1 - Math.floor(hash(`t:${e.id}:${p.id}`) * 6)), 8 + Math.floor(n * 9)).toISOString(),
      });
    }
  }
  // Occurrence-level override example: Michael can't make one Monday Sales Meeting.
  out.push({ id: "rsvp-monday-sales-michael-0914", eventId: "monday-sales", occurrenceDate: "2026-09-14", personId: "michael-torres", status: "declined", note: "At a closing", respondedAt: atTime(addDays(today(), -1), 15).toISOString() });
  return out;
}

const AUDITED = ["mortgage-lunch", "fair-housing-metro", "home-sales", "home-mixer", "q3-town-hall", "compliance-refresher", "ce-ethics", "monday-sales", "offsite"];

export function seedEventAudit(events: CalendarEvent[]): AuditEntry[] {
  const out: AuditEntry[] = [];
  for (const id of AUDITED) {
    const e = events.find((x) => x.id === id);
    if (!e) continue;
    const by = e.createdBy;
    const mk = (action: string, dayOffset: number, h: number, summary: string): AuditEntry => ({
      id: `aud-${id}-${action}`, entityType: "event", entityId: id, action, actorId: by, at: atTime(addDays(today(), dayOffset), h).toISOString(), summary,
    });
    out.push(mk("created", -35, 9, `Created "${e.title}"`), mk("published", -34, 10, "Published to the invite list"));
    if (e.rsvpRequired) out.push(mk("rsvp_required", -20, 14, "Turned on required RSVP with a deadline"));
    if (e.status === "cancelled") out.push(mk("cancelled", -3, 11, `Cancelled: ${e.cancelReason ?? "no reason given"}`));
  }
  const ml = events.find((x) => x.id === "mortgage-lunch");
  if (ml) out.push({ id: "aud-mortgage-lunch-conflict", entityType: "event", entityId: ml.id, action: "conflict_override", actorId: "dana-whitfield", at: atTime(addDays(today(), -2), 15).toISOString(), summary: "Scheduled over a room conflict with Lunch & Learn: Contract Basics" });
  return out;
}

/** Two sample links per main event; clicking shows "Opens in Documents". */
export function attachmentsFor(e: CalendarEvent): { name: string; kind: string }[] {
  if (e.links) return e.links.map((l) => ({ name: l.title || l.url, kind: "Link" }));
  if (e.isPersonal) return [];
  const byCat: Record<string, [string, string]> = {
    training: ["Course outline.pdf", "Slides (preview)"],
    compliance: ["Compliance checklist.pdf", "Advertising rules summary"],
    office_meeting: ["Agenda.docx", "Pipeline report"],
    brokerage: ["Presentation deck", "FAQ.pdf"],
    social: ["Venue map.pdf", "Parking details"],
  };
  const [a, b] = byCat[e.category] ?? ["Details.pdf", "More info"];
  return [{ name: a, kind: "Document" }, { name: b, kind: "Link" }];
}
