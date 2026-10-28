import { format, parseISO } from "date-fns";
import { Link } from "@tanstack/react-router";
import { Maximize2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useActingActor } from "../HomeStateProvider";
import { getRoot, getUnit } from "../orgScope";
import type { Actor, CalendarEvent } from "../types";
import type { VisibleOccurrence } from "../events/visibility";
import { EventDetail } from "./EventDetail";
import { describeRecurrence } from "../events/recurrence";

const t = (iso: string) => format(parseISO(iso), "h:mm a");

export function recurrenceSummary(e: CalendarEvent) {
  if (!e.recurrence) return null;
  const times = e.allDay ? "all day" : `${t(e.startAt)} to ${t(e.endAt)}`;
  return `${describeRecurrence(e.recurrence, parseISO(e.startAt))}, ${times}`;
}

export function audienceText(actor: Actor, e: CalendarEvent) {
  if (e.isPersonal) return "Only you";
  const a = e.audience;
  if (!a) return "Owner and admins only";
  const root = getRoot(actor.org)?.id;
  const names = a.unitIds.map((u) => (u === root && a.includeBelow ? "Everyone at Summit Realty Group" : getUnit(actor.org, u)?.name.replace(/ Office$/, "") ?? u));
  let s = names.join(", ");
  if (a.jobRoles?.length) s += ` (${a.jobRoles.map((r) => `${r.replace("_", " ")}s`).join(", ")} only)`;
  return s;
}

export function EventDrawer({ item, onClose, from, initialTab, originLabel }: { item: VisibleOccurrence | null; onClose: () => void; from: string; initialTab?: "details" | "roster" | "activity" | undefined; originLabel?: string | undefined }) {
  const actor = useActingActor();
  return (
    <Sheet open={!!item} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-lg">
        {item && (
          <>
            <SheetHeader className="sr-only">
              <SheetTitle>{item.event.title}</SheetTitle>
              <SheetDescription>Event details</SheetDescription>
            </SheetHeader>
            {originLabel && <p className="mb-2 text-xs text-muted-foreground">{originLabel}</p>}
            <EventDetail
              key={`${item.event.id}:${item.occ.occurrenceDate}:${initialTab ?? ""}`}
              initialTab={initialTab}
              from={from}
              actor={actor}
              event={item.event}
              occ={item.occ}
              headerAction={
                <Button asChild size="icon" variant="ghost" className="mr-6" aria-label="Open full page" title="Open full page">
                  <Link to="/calendar/events/$eventId" params={{ eventId: item.event.id }} search={{ date: item.occ.occurrenceDate, from: from || undefined }}>
                    <Maximize2 className="size-4" />
                  </Link>
                </Button>
              }
            />
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
