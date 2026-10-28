import type { Resource, ResourceKind, ResourcesData } from "./types";
import { addDays, atTime, today } from "../dates";

export const RESOURCES_VERSION = 7;
export const resourceSeedDescription = (name: string, unitId: string, legacy = false) => `${name} at ${unitId === "summit" ? "Summit Realty Group" : legacy ? unitId.replaceAll("-", " ") : unitId.split("-").map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(" ")}.`;
/** Only exact original seed descriptions change; renamed/moved/customized records retain every other value. */
export function upgradeSeedDescriptions(resources: Resource[]): Resource[] {
  const seeds = seedResources().resources;
  return resources.map(resource => {
    const seed = seeds.find(s => s.id === resource.id);
    return seed && resource.description === resourceSeedDescription(seed.name, seed.ownerUnitId, true)
      ? { ...resource, description: seed.description } : resource;
  });
}
export const withShiftRules = (r: Resource): Resource => r.reservationType !== "shift" ? r : {
  ...r, shiftRules: r.shiftRules ?? {
    signUpWindowDays: r.kind === "phone_duty" ? 7 : r.kind === "desk_duty" ? 21 : 14,
    perPersonLimit: { count: r.kind === "phone_duty" ? 2 : r.kind === "desk_duty" ? 3 : 4, period: "week" },
    releaseNoticeHours: r.kind === "phone_duty" ? 12 : 24,
    ...(r.kind === "phone_duty" ? { maxHoursPerPeriod: 6 } : {}),
  },
};
export const additionalShiftSeeds = () => [
  { resourceId: "ac-floor", day: 7, hour: 9, people: ["melissa-davis", "jenna-morgan"], capacity: 3 },
  { resourceId: "ac-floor", day: 2, hour: 9, people: ["michael-torres", "jenna-morgan", "chris-boone"], capacity: 3 },
  { resourceId: "ac-floor", day: 21, hour: 9, people: [], capacity: 3 },
  { resourceId: "ac-floor", day: 3, hour: 9, people: ["chris-boone"], capacity: 3 },
].map((s) => ({ resourceId: s.resourceId, start: atTime(addDays(today(), s.day), s.hour).toISOString(), end: atTime(addDays(today(), s.day), s.hour + 3).toISOString(), headcount: s.capacity, assignedPersonIds: s.people,
  assignments: s.people.map((personId) => ({ personId, signedUpAt: today().toISOString(), actorId: personId })) }));
export const withOpenRules = (r: Resource): Resource => r.reservationType !== "open" ? r : {
  ...r, openRules: r.openRules ?? {
    advanceBookingDays: r.id === "virtual-studio" ? null : r.id === "ac-lounge" ? 14 : 30,
    minDurationMinutes: 30, maxDurationMinutes: r.id === "ac-lounge" ? 60 : 120,
    maxActivePerPerson: r.id === "ac-lounge" ? 2 : 3, cancellationNoticeHours: r.id === "ac-projector" ? 0 : 2,
  },
};
export const withResourceHours = (r: Resource): Resource => r.reservationType === "open" ? {
  ...r, hours: r.hours ?? [{ days: [1, 2, 3, 4, 5], opens: "08:00", closes: r.id === "ac-lounge" ? "14:00" : "18:00" }],
  slotStep: r.slotStep ?? 30,
} : r;
export const seedShifts = () => ["ac-floor", "ac-phone", "ad-duty", "dn-floor"].map((resourceId) => ({
  resourceId, start: atTime(addDays(today(), 1), 9).toISOString(), end: atTime(addDays(today(), 1), 12).toISOString(),
  headcount: 3, assignedPersonIds: ["michael-torres"],
}));
const make = (id: string, name: string, kind: ResourceKind, ownerUnitId: string, overrides: Partial<Resource> = {}): Resource => ({
  id, name, kind, ownerUnitId, publicationUnitId: ownerUnitId,
  reservationType: ["floor_time", "desk_duty", "phone_duty"].includes(kind) ? "shift" : "open",
  audience: { unitIds: [ownerUnitId], includeBelow: true }, visibilityMode: "inherit",
  description: resourceSeedDescription(name, ownerUnitId),
  capacity: kind === "room" ? 12 : 1, amenities: kind === "room" ? ["Wi-Fi", "Display"] : [],
  location: ownerUnitId === "summit" ? "Virtual" : name, status: "active", ...overrides,
  ...(!["floor_time", "desk_duty", "phone_duty"].includes(kind) ? { hours: [{ days: [1, 2, 3, 4, 5], opens: "08:00", closes: id === "ac-lounge" ? "14:00" : "18:00" }], slotStep: 30 } : {}),
});
export function seedResources(): ResourcesData {
  return { version: RESOURCES_VERSION, resources: [
    make("ac-main", "Main Conference Room", "room", "austin-central"),
    make("ac-training", "Training Room A", "room", "austin-central", { capacity: 24 }),
    make("ac-lounge", "Collaboration Lounge", "room", "austin-central", { capacity: 8 }),
    make("ac-desk-1", "Shared Desk 1", "desk", "austin-central"),
    make("ac-desk-2", "Shared Desk 2", "desk", "austin-central", { status: "inactive" }),
    make("ac-projector", "Projector Kit", "equipment", "austin-central", { amenities: ["Projector", "HDMI cable"] }),
    make("ac-floor", "Floor Time", "floor_time", "austin-central"),
    make("ac-phone", "Phone Duty", "phone_duty", "austin-central"),
    make("ad-room", "Downtown Conference Room", "room", "austin-downtown"),
    make("ad-duty", "Desk Duty", "desk_duty", "austin-downtown"),
    make("cp-room", "Cedar Park Conference Room", "room", "cedar-park"),
    make("dn-room", "Conference Room", "room", "dallas-north"),
    make("dn-training", "Training Room", "room", "dallas-north", { capacity: 20 }),
    make("dn-floor", "Floor Time", "floor_time", "dallas-north"),
    make("virtual-studio", "Virtual Studio Room", "room", "summit", { capacity: 50, amenities: ["Video conferencing"] }),
    make("ac-broker", "Broker Office", "room", "austin-central", { capacity: 2, eligibility: { unitIds: ["summit"], includeBelow: true, permissionRoles: ["office_admin", "brokerage_admin"] } }),
    make("hc-room", "Hill Country Team Room", "room", "hill-country-team", { publicationUnitId: "austin-central", visibilityMode: "restricted", capacity: 6 }),
  ].map((r) => withShiftRules(withOpenRules(r))), reservations: [
    { id: "resource-booking-1", resourceId: "ac-main", start: atTime(today(), 8).toISOString(), end: atTime(today(), 14).toISOString(), bookedByPersonId: "dana-whitfield", status: "confirmed" },
    { id: "resource-booking-2", resourceId: "dn-room", start: atTime(today(), 8).toISOString(), end: atTime(today(), 10).toISOString(), bookedByPersonId: "maria-gonzalez", status: "confirmed" },
    { id: "resource-booking-3", resourceId: "ac-floor", start: atTime(today(), 10).toISOString(), end: atTime(today(), 12).toISOString(), bookedByPersonId: "michael-torres", status: "confirmed" },
  ], shifts: [...seedShifts(), ...additionalShiftSeeds()] };
}