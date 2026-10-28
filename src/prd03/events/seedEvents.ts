import type { Audience, CalendarEvent, EventCategory, EventLocation, Recurrence } from "../types";
import { addDays, atTime, today } from "../dates";

/** Every date is an offset from DEMO_TODAY (Wednesday, September 2, 2026). */
const ROOT = "summit";
const EVERYONE: Audience = { unitIds: [ROOT], includeBelow: true };
const office = (id: string, extra: Partial<Audience> = {}): Audience => ({ unitIds: [id], includeBelow: true, ...extra });

const iso = (dayOffset: number, h: number, m = 0) => atTime(addDays(today(), dayOffset), h, m).toISOString();
const dayIso = (dayOffset: number) => atTime(addDays(today(), dayOffset), 23, 59).toISOString();

interface Spec {
  id: string; title: string; category: EventCategory; description: string;
  day: number; start: [number, number?]; minutes: number;
  owner: string; host: string; audience?: Audience; location: EventLocation;
  recurrence?: Recurrence | null; status?: CalendarEvent["status"]; cancelReason?: string;
  personal?: boolean; rsvp?: number; visibilityMode?: "inherit" | "restricted"; createdBy?: string; detailLabel?: string; capacity?: number;
  attendanceMode?: CalendarEvent["attendanceMode"];
}

function ev(s: Spec): CalendarEvent {
  const startAt = iso(s.day, s.start[0], s.start[1] ?? 0);
  const endAt = new Date(new Date(startAt).getTime() + s.minutes * 60000).toISOString();
  const created = iso(-35, 9);
  return {
    id: s.id, kind: "event", title: s.title, category: s.category, description: s.description,
    startAt, endAt, allDay: false, recurrence: s.recurrence ?? null, location: s.location,
    hostPersonId: s.host, ownerUnitId: s.owner,
    ...(s.personal ? { ownerPersonId: s.host } : {}),
    ...(s.audience ? { audience: s.audience } : {}),
    ...(s.visibilityMode ? { visibilityMode: s.visibilityMode } : {}),
    isPersonal: !!s.personal, personal: !!s.personal,
    status: s.status ?? "published",
    ...(s.cancelReason ? { cancelReason: s.cancelReason } : {}),
    ...(s.detailLabel ? { detailLabel: s.detailLabel } : {}),
    ...(s.capacity ? { capacity: s.capacity } : {}),
    rsvpRequired: s.rsvp !== undefined,
    ...(s.attendanceMode ? { attendanceMode: s.attendanceMode } : {}),
    ...(s.rsvp !== undefined ? { rsvpDeadline: dayIso(s.rsvp) } : {}),
    createdBy: s.createdBy ?? s.host, createdAt: created, updatedAt: created,
  };
}

const AM = "austin-metro", DFW = "dallas-fort-worth", HC = "hill-country-team", LG = "lakeshore-group";
const AC = "austin-central", AD = "austin-downtown", CP = "cedar-park", DN = "dallas-north";
const room = (officeId: string, roomName: string): EventLocation => ({ type: "in_person", officeId, roomName });
const virtual: EventLocation = { type: "virtual", virtualUrl: "https://meet.summitrealty.example/live" };
const weekly = (byWeekday: number, until = 77): Recurrence => ({ freq: "weekly", byWeekday: [byWeekday], until: dayIso(until) });

export function seedEvents(): CalendarEvent[] {
  return [
    // Mirrors of the five Home "Upcoming Events" (same titles, dates and times as the Home card).
    ev({ id: "home-sales", title: "Sales Meeting", category: "office_meeting", day: 1, start: [9], minutes: 60, owner: AC, host: "dana-whitfield", audience: office(AC), location: room(AC, "Main Conference Room"), description: "Weekly pipeline review and office updates for Austin Central agents." }),
    ev({ id: "home-contract", title: "Contract Changes You Need to Know", category: "training", day: 2, start: [10], minutes: 90, owner: ROOT, host: "skye-patel", audience: EVERYONE, location: room(AC, "Training Room"), description: "A walkthrough of the latest TREC contract form changes and what they mean for your deals." }),
    ev({ id: "home-ce", title: "CE Course: Fair Housing Update", category: "training", day: 3, start: [13], minutes: 180, owner: ROOT, host: "skye-patel", audience: EVERYONE, location: room(AC, "Training Room"), rsvp: 2, detailLabel: "3 CE Credits", description: "Earn 3 CE credits with this Fair Housing update course." }),
    ev({ id: "home-mixer", title: "Fall Agent Mixer", category: "social", day: 8, start: [17], minutes: 150, owner: ROOT, host: "renata-okafor", audience: EVERYONE, location: { type: "in_person", roomName: "Rooftop Terrace, Austin Central" }, description: "Kick off the fall season with agents from every Summit office." }),
    ev({ id: "home-appraisal", title: "Appraisal Best Practices", category: "training", day: 15, start: [10], minutes: 60, owner: ROOT, host: "skye-patel", audience: EVERYONE, location: virtual, description: "How to prepare listings and comps for a smooth appraisal." }),

    // Brokerage-wide
    ev({ id: "q3-town-hall", title: "Summit Q3 Town Hall", category: "brokerage", day: 9, start: [11], minutes: 60, owner: ROOT, host: "renata-okafor", audience: EVERYONE, location: virtual, description: "Quarterly results, brokerage priorities and open Q&A with leadership." }),
    ev({ id: "commission-webinar", title: "2027 Commission Plan Webinar", category: "brokerage", day: 20, start: [13], minutes: 60, owner: ROOT, host: "renata-okafor", audience: EVERYONE, location: virtual, description: "An overview of next year's commission plan and how splits and caps will work." }),
    ev({ id: "compliance-refresher", title: "Annual Compliance Refresher", category: "compliance", day: 21, start: [9], minutes: 120, owner: ROOT, host: "renata-okafor", audience: EVERYONE, location: { type: "hybrid", officeId: AC, roomName: "Training Room", virtualUrl: "https://meet.summitrealty.example/compliance" }, rsvp: 14, attendanceMode: "required", description: "Required yearly refresher on advertising rules, disclosures and file documentation." }),
    ev({ id: "holiday-party", title: "Holiday Party", category: "brokerage", day: 98, start: [18], minutes: 180, owner: ROOT, host: "renata-okafor", audience: EVERYONE, location: { type: "in_person", roomName: "The Driskill Ballroom" }, description: "Celebrate the year with the whole Summit Realty Group family." }),
    ev({ id: "q2-town-hall", title: "Q2 Town Hall", category: "brokerage", day: -63, start: [11], minutes: 60, owner: ROOT, host: "renata-okafor", audience: EVERYONE, location: virtual, description: "Second-quarter results and leadership Q&A." }),

    // Austin Central
    ev({ id: "monday-sales", title: "Monday Sales Meeting", category: "office_meeting", day: -30, start: [9, 30], minutes: 60, owner: AC, host: "dana-whitfield", audience: office(AC), location: room(AC, "Main Conference Room"), recurrence: weekly(1), attendanceMode: "required", description: "Start the week with new listings, price changes and wins." }),
    ev({ id: "new-agent-orientation", title: "New Agent Orientation", category: "training", day: -29, start: [14], minutes: 120, owner: AC, host: "dana-whitfield", audience: office(AC, { jobRoles: ["agent"] }), location: room(AC, "Training Room"), recurrence: { freq: "biweekly", byWeekday: [2], until: dayIso(77) }, description: "Systems, policies and support resources for agents who are new to Summit." }),
    ev({ id: "lunch-learn", title: "Lunch & Learn: Contract Basics", category: "training", day: -28, start: [12], minutes: 60, owner: AC, host: "dana-whitfield", audience: office(AC), location: room(AC, "Collaboration Lounge"), recurrence: weekly(3), description: "Bring your lunch and your contract questions." }),
    ev({ id: "caravan", title: "Thursday Open House Caravan", category: "office_meeting", day: -27, start: [10], minutes: 120, owner: AC, host: "dana-whitfield", audience: office(AC), location: { type: "in_person", roomName: "Meets in the Austin Central lobby" }, recurrence: weekly(4), description: "Tour this week's new office listings together." }),
    ev({ id: "social-hour", title: "Office Social Hour", category: "social", day: -26, start: [16], minutes: 90, owner: AC, host: "dana-whitfield", audience: office(AC), location: room(AC, "Collaboration Lounge"), recurrence: { freq: "monthly", byWeekday: [5], until: dayIso(77) }, description: "Snacks, drinks and catching up with the office." }),
    ev({ id: "metro-tour", title: "Austin Metro Broker Open House Tour", category: "office_meeting", day: 6, start: [10], minutes: 180, owner: AM, host: "dana-whitfield", audience: office(AM), location: { type: "in_person", roomName: "Departs from Austin Central" }, description: "A joint tour of new listings across all three Austin-area offices." }),
    ev({ id: "q4-tax", title: "Q4 Tax Update Training", category: "training", day: 12, start: [13], minutes: 90, owner: AC, host: "dana-whitfield", createdBy: "dana-whitfield", status: "draft", audience: office(AC), location: room(AC, "Training Room"), description: "Draft: year-end tax planning tips for agents." }),
    ev({ id: "offsite", title: "Sales Strategy Offsite", category: "office_meeting", day: 16, start: [9], minutes: 360, owner: AC, host: "dana-whitfield", status: "cancelled", cancelReason: "Venue unavailable; we'll reschedule for Q4.", audience: office(AC), location: { type: "in_person", roomName: "Lake Travis Lodge" }, description: "A full-day planning session for Austin Central." }),

    // Manage-events attention examples: low-response RSVP deadline and a deliberate room clash with Lunch & Learn.
    ev({ id: "fair-housing-metro", title: "Fair Housing Update: Austin Metro", category: "compliance", day: 8, start: [13], minutes: 90, owner: AC, host: "dana-whitfield", audience: { unitIds: [AC, AD, CP], includeBelow: true }, location: room(AC, "Main Conference Room"), rsvp: 2, description: "Fair housing changes for agents in the three Austin-area offices." }),
    ev({ id: "mortgage-lunch", title: "Mortgage Partner Lunch", category: "office_meeting", day: 7, start: [12, 30], minutes: 60, owner: AC, host: "dana-whitfield", audience: office(AC), location: room(AC, "Collaboration Lounge"), description: "Meet our preferred lenders over lunch." }),

    // Austin Downtown
    ev({ id: "downtown-tour", title: "Downtown Tuesday Tour", category: "office_meeting", day: -29, start: [10], minutes: 120, owner: AD, host: "alicia-reyes", audience: office(AD), location: { type: "in_person", roomName: "Austin Downtown lobby" }, recurrence: weekly(2), description: "Weekly tour of new downtown listings." }),
    ev({ id: "photo-workshop", title: "Listing Photography Workshop", category: "training", day: 8, start: [14], minutes: 120, owner: AD, host: "alicia-reyes", audience: office(AD), location: room(AD, "Training Room"), description: "Shoot better listing photos with your phone." }),

    // Cedar Park
    ev({ id: "cp-huddle", title: "Cedar Park Agent Huddle", category: "office_meeting", day: -26, start: [9], minutes: 45, owner: CP, host: "rachel-nguyen", audience: office(CP), location: room(CP, "Conference Room"), recurrence: weekly(5), description: "Quick weekly check-in for Cedar Park agents." }),

    // Dallas North
    ev({ id: "dn-clinic", title: "Contract Review Clinic", category: "training", day: -27, start: [15], minutes: 60, owner: DN, host: "maria-gonzalez", audience: office(DN), location: room(DN, "Training Room"), recurrence: weekly(4), description: "Bring a contract and get it reviewed with the office manager." }),
    ev({ id: "dn-tour", title: "Dallas North Open House Tour", category: "office_meeting", day: -24, start: [13], minutes: 180, owner: DN, host: "maria-gonzalez", audience: office(DN), location: { type: "in_person", roomName: "Dallas North lobby" }, recurrence: { freq: "monthly", byWeekday: [0], until: dayIso(77) }, description: "Monthly tour of Dallas North listings." }),
    // Region and team events (inheritance and restricted visibility).
    ev({ id: "dfw-market", title: "DFW Market Update", category: "brokerage", day: 10, start: [10], minutes: 60, owner: DFW, host: "maria-gonzalez", audience: office(DFW), location: virtual, description: "Inventory, pricing and absorption trends across the Dallas-Fort Worth region." }),
    ev({ id: "hc-huddle", title: "Hill Country Team Huddle", category: "office_meeting", day: -27, start: [8, 30], minutes: 30, owner: HC, host: "michael-torres", audience: office(HC), visibilityMode: "restricted", location: room(AC, "Main Conference Room"), recurrence: weekly(2), description: "Weekly check-in for the Hill Country Team." }),
    ev({ id: "lg-review", title: "Lakeshore Group Listing Review", category: "office_meeting", day: -25, start: [15], minutes: 45, owner: LG, host: "emily-carter", audience: office(LG), visibilityMode: "restricted", location: room(AC, "Collaboration Lounge"), recurrence: weekly(4), description: "Weekly review of Lakeshore Group listings and pricing." }),

    // Training (brokerage-owned)
    ev({ id: "social-media", title: "Social Media for Agents", category: "training", day: 12, start: [11], minutes: 60, owner: ROOT, host: "skye-patel", audience: EVERYONE, location: virtual, description: "Build a steady, compliant social presence." }),
    ev({ id: "negotiation", title: "Negotiation Skills Series", category: "training", day: 13, start: [14], minutes: 90, owner: ROOT, host: "skye-patel", audience: EVERYONE, location: virtual, recurrence: { freq: "weekly", byWeekday: [2], count: 3 }, description: "A three-part series on negotiating offers, repairs and multiple-offer situations." }),
    ev({ id: "ce-ethics", title: "License Renewal CE: Ethics", category: "training", day: 27, start: [9], minutes: 180, owner: ROOT, host: "skye-patel", audience: EVERYONE, location: room(AC, "Training Room"), rsvp: -1, detailLabel: "4 CE Credits", description: "Required ethics hours for license renewal." }),
    // Capacity preview examples: one spot left, and full with a waitlist.
    ev({ id: "luxury-workshop", title: "Luxury Marketing Workshop", category: "training", day: 12, start: [15], minutes: 120, owner: ROOT, host: "skye-patel", audience: EVERYONE, location: room(AC, "Training Room"), capacity: 12, description: "Positioning, staging and marketing for high-end listings. Seats are limited." }),
    ev({ id: "photo-masterclass", title: "Real Estate Photography Masterclass", category: "training", day: 16, start: [10], minutes: 180, owner: ROOT, host: "skye-patel", audience: EVERYONE, location: room(AC, "Collaboration Lounge"), capacity: 10, description: "Hands-on lighting, composition and editing with a professional photographer." }),
    ev({ id: "awards-dinner", title: "Year-End Awards Dinner", category: "brokerage", day: 91, start: [18], minutes: 180, owner: ROOT, host: "renata-okafor", createdBy: "renata-okafor", status: "draft", audience: EVERYONE, location: { type: "in_person", roomName: "Venue to be confirmed" }, description: "Draft: annual awards celebration." }),

    // Melissa's personal events
    ev({ id: "p-listing", title: "Listing appointment", category: "personal", day: 0, start: [11], minutes: 60, owner: AC, host: "melissa-davis", personal: true, location: { type: "in_person", roomName: "4812 Cedar Bend Dr" }, description: "Listing presentation with the sellers." }),
    ev({ id: "p-pickup", title: "School pickup", category: "personal", day: 0, start: [15, 15], minutes: 30, owner: AC, host: "melissa-davis", personal: true, location: { type: "in_person", roomName: "School" }, description: "" }),
    ev({ id: "p-amy", title: "Call with Amy Smith", category: "personal", day: 1, start: [16], minutes: 30, owner: AC, host: "melissa-davis", personal: true, location: { type: "virtual" }, description: "Follow-up call about her home search." }),
    ev({ id: "p-yoga", title: "Yoga", category: "personal", day: -25, start: [8], minutes: 60, owner: AC, host: "melissa-davis", personal: true, location: { type: "in_person", roomName: "Studio" }, recurrence: { freq: "weekly", byWeekday: [6] }, description: "" }),
  ];
}
