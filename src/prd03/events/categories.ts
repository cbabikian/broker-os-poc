import type { EventCategory } from "../types";

/**
 * Calendar sources shown as checkboxes. Config-driven so later experiences
 * (reservations, shifts) can add entries. Colors use existing design tokens.
 */
export interface CalendarSource { id: EventCategory; label: string; chip: string; dot: string; pill: string }

export const CALENDAR_SOURCES: CalendarSource[] = [
  { id: "personal", label: "My calendar", chip: "border border-border border-l-[3px] border-l-foreground/50 bg-card text-foreground", dot: "border-2 border-foreground/50 bg-card", pill: "border border-border bg-card text-foreground" },
  { id: "brokerage", label: "Brokerage-wide", chip: "border-l-[3px] border-l-brand bg-brand-soft text-brand", dot: "bg-brand", pill: "bg-brand-soft text-brand" },
  { id: "training", label: "Training", chip: "border-l-[3px] border-l-warn bg-warn-soft text-foreground", dot: "bg-warn", pill: "bg-warn-soft text-warn" },
  { id: "compliance", label: "Compliance", chip: "border-l-[3px] border-l-urgent bg-urgent-soft text-foreground", dot: "bg-urgent", pill: "bg-urgent-soft text-urgent" },
  { id: "office_meeting", label: "Office Meeting", chip: "border-l-[3px] border-l-primary bg-primary/10 text-foreground", dot: "bg-primary", pill: "bg-primary/10 text-primary" },
  { id: "social", label: "Social", chip: "border-l-[3px] border-l-muted-foreground/60 bg-secondary text-foreground", dot: "bg-muted-foreground/60", pill: "bg-secondary text-muted-foreground" },
];

export const CATEGORY_IDS = CALENDAR_SOURCES.map((c) => c.id);
export const sourceFor = (id: EventCategory) => CALENDAR_SOURCES.find((c) => c.id === id) ?? CALENDAR_SOURCES[0]!;
