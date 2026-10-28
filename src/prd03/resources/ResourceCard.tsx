import { ArrowUpRight, CalendarClock, Check, DoorOpen, Headphones, Laptop, LockKeyhole, Phone, Projector, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Actor } from "../types";
import { getUnit } from "../orgScope";
import { openStatus, resourceAccess, shiftStatus } from "./hub";
import { RESOURCE_KIND_LABELS, type Resource, type ResourceKind, type ResourcesData } from "./types";

export const resourceVisuals: Record<ResourceKind, { icon: typeof DoorOpen; className: string }> = {
  room: { icon: DoorOpen, className: "bg-info-soft text-info" },
  desk: { icon: Laptop, className: "bg-ok-soft text-ok" },
  equipment: { icon: Projector, className: "bg-warn-soft text-warn" },
  floor_time: { icon: Users, className: "bg-accent text-accent-foreground" },
  desk_duty: { icon: Headphones, className: "bg-brand-soft text-brand" },
  phone_duty: { icon: Phone, className: "bg-secondary text-secondary-foreground" },
};
export function ResourceAccessBadge({ resource, actor, contextId }: { resource: Resource; actor: Actor; contextId: string }) {
  const access = resourceAccess(resource, actor, contextId);
  if (access.inactive) return <span className="text-xs font-semibold text-muted-foreground">Inactive</span>;
  const Icon = access.allowed ? Check : LockKeyhole;
  return <div className={`flex items-start gap-1.5 text-xs ${access.allowed ? "text-ok" : "text-muted-foreground"}`}>
    <Icon className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
    <span><span className="font-semibold">{access.label}</span>{access.reason && `: ${access.reason}`}</span>
  </div>;
}
export function ResourceCard({ resource, data, actor, contextId, onOpen }: { resource: Resource; data: ResourcesData; actor: Actor; contextId: string; onOpen: () => void }) {
  const visual = resourceVisuals[resource.kind];
  const Icon = visual.icon;
  const status = openStatus(resource, data);
  const shift = shiftStatus(resource, data);
  return <article className="relative flex min-w-0 flex-col overflow-hidden rounded-lg border border-border bg-card shadow-card transition-shadow hover:shadow-md focus-within:ring-2 focus-within:ring-ring">
    <div className={`flex h-24 items-center justify-center ${visual.className}`}><Icon className="size-9" strokeWidth={1.5} aria-hidden="true" /></div>
    <div className="flex flex-1 flex-col gap-3 p-4">
      <div>
        <div className="mb-1 flex items-center justify-between gap-2 text-xs text-muted-foreground"><span>{RESOURCE_KIND_LABELS[resource.kind]}</span>{resource.status === "inactive" && <span className="rounded-sm bg-muted px-1.5 py-0.5 font-semibold">Inactive</span>}</div>
        <h2 className="text-base font-semibold leading-snug"><Button variant="link" className="h-auto w-full justify-start whitespace-normal p-0 text-left text-base text-foreground after:absolute after:inset-0" onClick={onOpen}>{resource.name}<ArrowUpRight className="ml-auto size-4 shrink-0 text-muted-foreground" aria-hidden="true" /></Button></h2>
        <p className="mt-1 text-xs text-muted-foreground">{getUnit(actor.org, resource.ownerUnitId)?.name ?? resource.ownerUnitId}</p>
      </div>
      <p className="text-xs text-muted-foreground">{resource.amenities.length ? resource.amenities.slice(0, 2).join(" · ") : `Capacity: ${resource.capacity}`}{resource.kind === "room" && ` · ${resource.capacity} people`}</p>
      <div className="mt-auto border-t border-border pt-3">
        {resource.status !== "inactive" && <div className="mb-2 flex items-start gap-1.5 text-xs"><CalendarClock className={`size-3.5 shrink-0 ${status.available ? "text-ok" : "text-muted-foreground"}`} aria-hidden="true" /><div><p className="font-medium">{resource.reservationType === "open" ? status.label : shift.label}</p>{resource.reservationType === "shift" && <p className="mt-1 text-muted-foreground">Open spots: {shift.spots}</p>}</div></div>}
        {resource.status !== "inactive" && <ResourceAccessBadge resource={resource} actor={actor} contextId={contextId} />}
      </div>
    </div>
  </article>;
}