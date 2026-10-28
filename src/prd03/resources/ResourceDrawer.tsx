import { CalendarClock, MapPin } from "lucide-react";
import { getRouteApi, Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import type { Actor } from "../types";
import { getUnit } from "../orgScope";
import { ResourceAccessBadge, resourceVisuals } from "./ResourceCard";
import { openStatus, shiftStatus } from "./hub";
import { RESOURCE_KIND_LABELS, type Resource, type ResourcesData } from "./types";
import { serializeHub } from "./availability";
import { BookingRules, ReserveButton } from "./ReservationControls";

import { ShiftRulesSummary } from "./ShiftControls";

export function ResourceDrawer({ resource, data, actor, contextId, requested, onClose }: { resource: Resource | undefined; data: ResourcesData; actor: Actor; contextId: string; requested: boolean; onClose: () => void }) {
  const search = getRouteApi("/calendar_/resources").useSearch();
  const visual = resource ? resourceVisuals[resource.kind] : undefined;
  const Icon = visual?.icon ?? MapPin;
  return <Sheet open={requested} onOpenChange={(open) => { if (!open) onClose(); }}>
    <SheetContent className="w-full overflow-y-auto sm:max-w-md">
      {resource ? <>
        <div className={`mb-5 flex h-32 items-center justify-center rounded-lg ${visual?.className}`}><Icon className="size-12" strokeWidth={1.5} aria-hidden="true" /></div>
        <SheetHeader className="pr-5 text-left"><p className="text-xs text-muted-foreground">{RESOURCE_KIND_LABELS[resource.kind]}</p><SheetTitle>{resource.name}</SheetTitle><SheetDescription>{resource.description}</SheetDescription></SheetHeader>
        <div className="my-6 space-y-5 text-sm">
          <dl className="space-y-4"><div><dt className="text-xs text-muted-foreground">Location</dt><dd className="mt-1">{resource.location}</dd></div><div><dt className="text-xs text-muted-foreground">Owning unit</dt><dd className="mt-1">{getUnit(actor.org, resource.ownerUnitId)?.name ?? resource.ownerUnitId}</dd></div><div><dt className="text-xs text-muted-foreground">Capacity</dt><dd className="mt-1">{resource.capacity}</dd></div><div><dt className="text-xs text-muted-foreground">Amenities</dt><dd className="mt-1">{resource.amenities.join(" · ") || "None listed"}</dd></div></dl>
          {resource.status === "inactive" ? <p className="font-semibold text-muted-foreground">Inactive</p> : <div className="flex items-start gap-2"><CalendarClock className="size-4 text-muted-foreground" /><div>{resource.reservationType === "open" ? openStatus(resource, data).label : <>{shiftStatus(resource, data).label}<p className="mt-1 text-muted-foreground">Open spots: {shiftStatus(resource, data).spots}</p></>}</div></div>}
          <div className="border-t border-border pt-4"><h3 className="mb-2 font-semibold">{resource.reservationType === "shift" ? "Sign-up rules" : "Booking rules"}</h3>{resource.reservationType === "shift" ? <ShiftRulesSummary resource={resource} /> : <BookingRules resource={resource} />}</div>
          {resource.status !== "inactive" && <ResourceAccessBadge resource={resource} actor={actor} contextId={contextId} />}
        </div>
        {resource.reservationType === "open" && <ReserveButton resource={resource} />}
        <Button asChild variant="outline" className="mt-3 w-full"><Link to="/calendar/resources/$resourceId" params={{ resourceId: resource.id }} search={{ from: serializeHub(search), view: undefined, date: undefined, slot: undefined, booking: undefined }}>View details</Link></Button>
      </> : <SheetHeader className="pr-6 text-left"><SheetTitle>Resource unavailable</SheetTitle><SheetDescription>Not available in this view.</SheetDescription></SheetHeader>}
    </SheetContent>
  </Sheet>;
}