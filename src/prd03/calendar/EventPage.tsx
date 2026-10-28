import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { useActingActor, useViewingContext } from "../HomeStateProvider";
import { usePrd03Data } from "../store";
import { today } from "../dates";
import { canSeeEvent, pickOccurrence } from "../events/visibility";
import type { CalSearch } from "./CalendarPage";
import { EventDetail } from "./EventDetail";
import { effectiveEvent } from "../events/recurrence";
import { NotFound, PermissionDenied } from "./Panels";

import { backOptions } from "./search";
export { parseFrom } from "./search";

export function EventPage({ eventId, date, from }: { eventId: string; date?: string | undefined; from?: string | undefined }) {
  const actor = useActingActor();
  const data = usePrd03Data();
  const back = backOptions(from);
  const backLink = (label = "Back to Calendar") => (
    <Button asChild variant="outline" size="sm"><Link {...back}><ArrowLeft className="size-3.5" /> {label}</Link></Button>
  );
  const e = data.events.find((x) => x.id === eventId);
  const [contextId] = useViewingContext();
  const allowed = e && (canSeeEvent(actor, e, true, contextId) || canSeeEvent(actor, e, true));
  const occ = e && allowed ? pickOccurrence(e, date, today()) : undefined;

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Breadcrumb>
          <BreadcrumbList>
            <BreadcrumbItem><BreadcrumbLink asChild><Link {...back}>Calendar</Link></BreadcrumbLink></BreadcrumbItem>
            <BreadcrumbSeparator />
            {/* Title only when the user may see the event, so a denied link reveals nothing. */}
            <BreadcrumbItem><BreadcrumbPage>{e && allowed ? e.title : !e ? "Not found" : "Event"}</BreadcrumbPage></BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
        {backLink("Back")}
      </div>
      {!e ? (
        <NotFound title="We couldn't find that event" body="It may have been removed, or the link may be incomplete." action={backLink()} />
      ) : !allowed ? (
        <PermissionDenied body="This event isn't shared with your office or team. If you think you should see it, ask your office admin." action={backLink()} />
      ) : !occ ? (
        <NotFound title="No date found for this event" action={backLink()} />
      ) : (
        <div className="rounded-xl border border-border bg-card p-5 sm:p-6">
          <EventDetail actor={actor} event={effectiveEvent(e, occ)} occ={occ} from={from} />
        </div>
      )}
    </div>
  );
}
