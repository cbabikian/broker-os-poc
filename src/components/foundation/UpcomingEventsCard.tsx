import { useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { CalendarPlus, Check } from "lucide-react";
import { useActingActor, useViewingContext } from "@/prd03/HomeStateProvider";
import { usePrd03Data } from "@/prd03/store";
import { useResourcesData } from "@/prd03/resources/store";
import { today } from "@/prd03/dates";
import { isGoing, upcomingForHome } from "@/prd03/home/homeFeed";
import { setHomeGoing } from "@/prd03/home/homeActions";
import { toast } from "sonner";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

type EventItem = {
  id: string;
  eventId?: string;
  occurrenceDate?: string | null;
  month: string;
  day: string;
  title: string;
  meta: string;
  action: "rsvp" | "calendar" | "view";
  sortKey: number;
};

/** Original inline list: fallback only, used if the shared store can't be read. */
const FALLBACK_EVENTS: EventItem[] = [
  {
    id: "sales",
    month: "Sep",
    day: "3",
    title: "Sales Meeting",
    meta: "Tomorrow (Sept 3) · 9:00 AM",
    action: "calendar",
    sortKey: 3,
  },
  {
    id: "contract",
    month: "Sep",
    day: "4",
    title: "Contract Changes You Need to Know",
    meta: "Thursday · 10:00 AM · Training Room A",
    action: "rsvp",
    sortKey: 4,
  },
  {
    id: "ce",
    month: "Sep",
    day: "5",
    title: "CE Course: Fair Housing Update",
    meta: "Friday · 1:00 PM · 3 CE Credits",
    action: "rsvp",
    sortKey: 5,
  },
  {
    id: "mixer",
    month: "Sep",
    day: "10",
    title: "Fall Agent Mixer",
    meta: "Sept 10 · 5:00 PM",
    action: "rsvp",
    sortKey: 10,
  },
  {
    id: "appraisal",
    month: "Sep",
    day: "17",
    title: "Appraisal Best Practices",
    meta: "Sept 17 · 10:00 AM",
    action: "rsvp",
    sortKey: 17,
  },
];

const FALLBACK_VISIBLE = ["mixer", "appraisal", "sales"];
const CARD_COUNT = 3;

export function UpcomingEventsCard({
  mixerGoing = false,
  onMixerRsvp,
  empty = false,
}: {
  mixerGoing?: boolean;
  onMixerRsvp?: () => void;
  empty?: boolean;
} = {}) {
  const [going, setGoing] = useState<string[]>([]);
  const [allOpen, setAllOpen] = useState(false);
  const navigate = useNavigate();
  const data = usePrd03Data();
  const resources = useResourcesData();
  const actor = useActingActor();
  const [contextId] = useViewingContext();

  // Shared Calendar & Events data; the inline list is only a safety net.
  const shared = useMemo<EventItem[] | null>(() => {
    try {
      return upcomingForHome(data, today(), 5, contextId, actor, resources).map((it, i) => ({ ...it, sortKey: i }));
    } catch {
      return null;
    }
  }, [data, contextId, actor, resources]);
  const events = empty ? [] : shared ?? FALLBACK_EVENTS;
  const cardEvents = empty ? [] : shared ? shared.slice(0, CARD_COUNT) : FALLBACK_VISIBLE.map((id) => FALLBACK_EVENTS.find((e) => e.id === id)!);
  const openEvent = (ev: EventItem) => {
    if (!ev.eventId) return;
    setAllOpen(false);
    navigate({ to: "/calendar/events/$eventId", params: { eventId: ev.eventId }, search: ev.occurrenceDate ? { date: ev.occurrenceDate, from: "_origin=%2F" } : { from: "_origin=%2F" } });
  };

  function isGoing_(ev: EventItem) {
    return isGoing(data.rsvps, ev.eventId!, ev.occurrenceDate ?? null);
  }

  function renderRow(ev: EventItem) {
    const isGoing = ev.eventId
      ? isGoing_(ev)
      : going.includes(ev.id) || (ev.id === "mixer" && mixerGoing);
    return (
      <div key={ev.id} className="flex items-center gap-3 rounded-lg px-1 py-2">
        <div className="flex size-10 shrink-0 flex-col items-center justify-center rounded-lg bg-secondary leading-none">
          <span className="text-[10px] font-bold uppercase text-muted-foreground">{ev.month}</span>
          <span className="text-sm font-bold">{ev.day}</span>
        </div>
        <div className="min-w-0 flex-1">
          {ev.eventId ? (
            <button type="button" onClick={() => openEvent(ev)} className="block max-w-full truncate text-left text-sm font-semibold leading-tight hover:underline">
              {ev.title}
            </button>
          ) : (
            <p className="truncate text-sm font-semibold leading-tight">{ev.title}</p>
          )}
          <p className="truncate text-xs text-muted-foreground">{ev.meta}</p>
        </div>
        {ev.action === "rsvp" ? (
          <button
            type="button"
            onClick={() => {
              if (ev.eventId) {
                setHomeGoing(data, ev.eventId, ev.occurrenceDate ?? null, !isGoing);
                if (isGoing) toast(`RSVP removed for ${ev.title}.`);
                else toast.success(`RSVP confirmed for ${ev.title}.`);
                return;
              }
              if (isGoing) return;
              if (ev.id === "mixer") onMixerRsvp?.();
              setGoing((g) => [...g, ev.id]);
              toast.success(`RSVP confirmed for ${ev.title}.`);
            }}
            className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold transition-colors ${
              isGoing
                ? "bg-ok-soft text-ok"
                : "border border-border bg-card text-foreground hover:bg-secondary"
            }`}
          >
            {isGoing ? (
              <span className="inline-flex items-center gap-1">
                <Check className="size-3" /> Going
              </span>
            ) : (
              "RSVP"
            )}
          </button>
        ) : ev.action === "view" ? (
          <button
            type="button"
            onClick={() => openEvent(ev)}
            className="inline-flex shrink-0 items-center gap-1 rounded-full border border-border bg-card px-2.5 py-1 text-xs font-semibold transition-colors hover:bg-secondary"
          >
            View
          </button>
        ) : (
          <button
            type="button"
            onClick={() => toast("Added to your calendar.")}
            className="inline-flex shrink-0 items-center gap-1 rounded-full border border-border bg-card px-2.5 py-1 text-xs font-semibold transition-colors hover:bg-secondary"
          >
            <CalendarPlus className="size-3" /> Add
          </button>
        )}
      </div>
    );
  }

  return (
    <section className="surface-card px-4 py-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold tracking-tight">Upcoming Events</h2>
        <button
          type="button"
          onClick={() => setAllOpen(true)}
          className="text-xs font-semibold text-primary hover:underline"
        >
          View all →
        </button>
      </div>

      <div className="mt-1 flex flex-col divide-y divide-border">
        {cardEvents.map((ev) => renderRow(ev))}
        {cardEvents.length === 0 && <p className="py-3 text-xs text-muted-foreground">No upcoming events</p>}
      </div>

      <Sheet open={allOpen} onOpenChange={setAllOpen}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-md">
          <SheetHeader>
            <SheetTitle>Upcoming Events</SheetTitle>
            <SheetDescription>All scheduled events at Summit Realty Group.</SheetDescription>
          </SheetHeader>
          <div className="flex flex-col divide-y divide-border px-4 pb-6">
            {[...events].sort((a, b) => a.sortKey - b.sortKey).map((ev) => renderRow(ev))}
          </div>
        </SheetContent>
      </Sheet>
    </section>
  );
}
