/** PRD-03 (Scheduling, Tasking & Office Operations) shared data types. Isolated from existing Home data. */

export interface OrgLevelDefinition { id: string; label: string; rank: number }
export interface OrgUnit { id: string; name: string; parentId: string | null; levelId: string; isLocation: boolean }
export interface Org { levels: OrgLevelDefinition[]; units: OrgUnit[] }
export interface Department { id: string; name: string; memberIds: string[] }

export type JobRole = "agent" | "staff" | "office_manager" | "compliance_officer" | "ops_admin";
export interface Person {
  id: string;
  name: string;
  email: string;
  phone?: string;
  initials: string;
  /** Existing photo URL when one exists; otherwise initials are the fallback. */
  photo?: string;
  /** True when this person already appears in the existing Home dashboard (attached by name, never edited). */
  existingDashboardPerson?: boolean;
  title: string;
  homeUnitId: string;
  jobRole: JobRole;
  isNewAgent: boolean;
}

/** Roles are open strings so later PRDs can register more via roleCapabilities config. */
export type PermissionRole = "agent" | "office_admin" | "brokerage_admin" | (string & {});
export interface RoleAssignment { personId: string; role: PermissionRole; managedUnitIds: string[] }

export type ItemKind = "event" | "resource" | "reservation" | "shift" | "task" | "poll" | (string & {});
export type Action = "view" | "create" | "edit" | "cancel" | "delete" | "administer" | "respond" | "reserve" | "signup" | "configure" | "assign" | "approve" | (string & {});

export interface Audience { unitIds: string[]; includeBelow: boolean; jobRoles?: string[]; personIds?: string[]; /** Configurable permission roles for eligibility, separate from a person's job role. */ permissionRoles?: PermissionRole[]; /** Only people whose isNewAgent is true. */ newAgentsOnly?: boolean }
export interface ScopedItem {
  id?: string;
  kind: ItemKind;
  ownerUnitId: string;
  ownerPersonId?: string;
  /** Personal items (own calendar event, own task) can be changed by their owner if the role allows own-item changes. */
  personal?: boolean | undefined;
  audience?: Audience | undefined;
  /** Unit the item is published to (defaults to the audience units, then the owner unit). */
  publicationUnitId?: string | undefined;
  /** "inherit" (default for unit-only audiences) or "restricted" (narrowed audiences, team-level items). */
  visibilityMode?: "inherit" | "restricted" | undefined;
  /** Who may respond/sign up; defaults to the audience. */
  eligibility?: Audience | undefined;
  /** Resource-only metadata bridged into the shared permission composition. */
  resourceState?: "active" | "inactive";
  reservationType?: "open" | "shift";
  /** Task participation bridge: identity-based, never organizational viewing context. */
  taskAccess?: { senderId: string; recipientIds: string[]; departmentMemberIds: string[]; departmentManagerIds: string[]; sendingDepartmentManagerIds?: string[]; queueMemberIds?: string[]; queueManagerIds?: string[]; status: string; responderIds?: string[]; sendTarget?: "person" | "group" | "department" | "unit" };
}

export interface Notification { id: string; recipientId: string; type: string; title: string; body: string; link: string; createdAt: string; readAt: string | null }
export interface AuditEntry { id: string; entityType: string; entityId: string; action: string; actorId: string; at: string; summary: string; details?: Record<string, unknown> }

/** Actor = everything the permission helpers need about the current user. */
export interface Actor { org: Org; person: Person; assignment: RoleAssignment }

export interface Prd03Data {
  version: number;
  org: Org;
  departments: Department[];
  people: Person[];
  roleAssignments: RoleAssignment[];
  notifications: Notification[];
  auditLog: AuditEntry[];
  events: CalendarEvent[];
  rsvps: Rsvp[];
  /** Future PRD-03 collections (events, resources, reservations, shifts, tasks, polls) are added here. */
  collections: Record<string, ScopedItem[]>;
}

export type EventCategory = "personal" | "brokerage" | "training" | "compliance" | "office_meeting" | "social";
/**
 * Monthly modes: byMonthDay = "on day 15"; byWeekday + bySetPos = "on the 2nd Thursday".
 * Legacy monthly rules without either fall back to the first date's day (or its weekday ordinal when byWeekday is set).
 */
export interface Recurrence { freq: "daily" | "weekly" | "biweekly" | "monthly"; byWeekday?: number[]; byMonthDay?: number; bySetPos?: number; until?: string; count?: number }
export interface EventLocation { type: "in_person" | "virtual" | "hybrid"; officeId?: string; roomName?: string; virtualUrl?: string; /** Linked reservable resource; holds are computed from the event, never stored. */ resourceId?: string }
export interface CalendarEvent extends ScopedItem {
  id: string;
  kind: "event";
  title: string;
  category: EventCategory;
  description: string;
  startAt: string;
  endAt: string;
  allDay: boolean;
  recurrence: Recurrence | null;
  location: EventLocation;
  hostPersonId: string;
  isPersonal: boolean;
  status: "draft" | "published" | "cancelled";
  cancelReason?: string;
  rsvpRequired: boolean;
  /** Schedule assignment only; omitted means optional. Does not change RSVP or form behavior. */
  attendanceMode?: "optional" | "required";
  rsvpDeadline?: string;
  /** Optional short label (e.g. "3 CE Credits") shown in the Home card meta and event detail. Data only. */
  detailLabel?: string;
  /** Preview: maximum Going count (1 to 500). When full, new answers join the waitlist. */
  capacity?: number;
  /** Up to 5 links shown under the description. */
  links?: { title: string; url: string }[];
  /** Personal-event reminder (stored only). */
  reminderMinutes?: number;
  /** Per-date changes to a recurring series, keyed by the original occurrence date. */
  exceptions?: EventException[];
  /** "This and following" cancellation: every occurrence on or after this date is cancelled. */
  cancelledFrom?: { date: string; reason: string };
  /** Set when the time was changed with Reschedule; drives the "Updated" pill. */
  rescheduledAt?: string;
  /** Shared id for all parts of a split series, and the event this part was split from. */
  seriesId?: string;
  splitFromEventId?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}
export interface OccurrenceOverrides { title?: string; description?: string; location?: EventLocation; hostPersonId?: string; startAt?: string; endAt?: string }
export interface EventException { occurrenceDate: string; type: "modified" | "cancelled"; overrides?: OccurrenceOverrides; reason?: string; rescheduledAt?: string; updatedAt: string }
export interface Occurrence {
  eventId: string; occurrenceDate: string; startAt: string; endAt: string;
  cancelled?: boolean; cancelReason?: string; modified?: boolean; overrides?: OccurrenceOverrides; rescheduledAt?: string;
}

/** "waitlisted" is used only when an event has a capacity and is full (preview capability). */
export type RsvpStatus = "going" | "maybe" | "declined" | "waitlisted";
/** occurrenceDate null = applies to the whole series (or the single event). */
export interface Rsvp { id: string; eventId: string; occurrenceDate: string | null; personId: string; status: RsvpStatus; note?: string; respondedAt: string }
