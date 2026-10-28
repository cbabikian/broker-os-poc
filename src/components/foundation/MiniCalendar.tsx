import { useMemo, useState } from "react";
import { ArrowUpRight, ChevronLeft, ChevronRight } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Link, useNavigate } from "@tanstack/react-router";
import { usePrd03Data } from "@/prd03/store";
import { useActingActor, useViewingContext } from "@/prd03/HomeStateProvider";
import { miniCalendarDays } from "@/prd03/home/homeFeed";
import { useResourcesData } from "@/prd03/resources/store";
import { useTasksData } from "@/prd03/tasks/store";
import { defaultCalendarSources } from "@/prd03/calendar/projection";

type CalEvent = { name: string; time: string; eventId?: string; location?: string };
const DAY_LIMIT = 4;

// Events keyed by "YYYY-M-D". Foundation's Calendar module doesn't exist yet,
// so day detail stays a simulated deep link like our other Calendar references.
// Original inline data: fallback only, used if the shared store can't be read.
const FALLBACK_EVENTS: Record<string, CalEvent[]> = {
  "2026-9-3": [{ name: "Sales Meeting", time: "11:30 AM" }],
  "2026-9-4": [{ name: "Contract Training", time: "1:00 PM" }],
  "2026-9-5": [{ name: "CE Course", time: "9:00 AM" }],
  "2026-9-10": [{ name: "Fall Agent Mixer", time: "5:00 PM" }],
  "2026-9-17": [{ name: "Appraisal Best Practices", time: "12:00 PM" }],
};

const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];
const TODAY = { year: 2026, month: 9, day: 2 }; // September 2, 2026

type Cell = { year: number; month: number; day: number; inMonth: boolean };

function buildCells(year: number, month: number): Cell[] {
  const firstDow = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const cells: Cell[] = [];
  // Leading days from the previous month
  for (let i = firstDow; i > 0; i--) {
    const d = new Date(Date.UTC(year, month - 1, 1 - i));
    cells.push({ year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate(), inMonth: false });
  }
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  for (let d = 1; d <= daysInMonth; d++) cells.push({ year, month, day: d, inMonth: true });
  // Trailing days to complete the last week
  while (cells.length % 7 !== 0) {
    const last = cells[cells.length - 1] as Cell;
    const d = new Date(Date.UTC(last.year, last.month - 1, last.day + 1));
    cells.push({ year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate(), inMonth: false });
  }
  return cells;
}

export function MiniCalendar({ empty = false }: { empty?: boolean }) {
  const [view, setView] = useState({ year: TODAY.year, month: TODAY.month });
  const [selected, setSelected] = useState<Cell | null>(null);
  const navigate = useNavigate();
  const isoOf = (c: Cell) => `${c.year}-${String(c.month).padStart(2, "0")}-${String(c.day).padStart(2, "0")}`;

  const monthLabel = useMemo(
    () =>
      new Date(Date.UTC(view.year, view.month - 1, 1)).toLocaleDateString("en-US", {
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      }),
    [view]
  );

  const data = usePrd03Data();
  const resources = useResourcesData(), tasks = useTasksData();
  const actor = useActingActor();
  const [contextId] = useViewingContext();
  const EVENTS = useMemo<Record<string, CalEvent[]>>(() => {
    try {
      if (empty) return {};
      // Include adjacent months so leading/trailing days are marked too.
      const prev = new Date(view.year, view.month - 2, 1), next = new Date(view.year, view.month, 1);
      return {
        ...miniCalendarDays(data, prev.getFullYear(), prev.getMonth() + 1, contextId, actor, resources, tasks),
        ...miniCalendarDays(data, next.getFullYear(), next.getMonth() + 1, contextId, actor, resources, tasks),
        ...miniCalendarDays(data, view.year, view.month, contextId, actor, resources, tasks),
      };
    } catch {
      return FALLBACK_EVENTS;
    }
  }, [data, view, contextId, actor, empty, resources, tasks]);
  const cells = useMemo(() => buildCells(view.year, view.month), [view]);
  const monthHasEvents = useMemo(
    () => cells.some((c) => c.inMonth && EVENTS[`${c.year}-${c.month}-${c.day}`]),
    [cells, EVENTS]
  );

  const shiftMonth = (delta: number) =>
    setView((v) => {
      const d = new Date(Date.UTC(v.year, v.month - 1 + delta, 1));
      return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1 };
    });

  const selectedEvents = selected
    ? EVENTS[`${selected.year}-${selected.month}-${selected.day}`] ?? []
    : [];

  return (
    <section className="surface-card">
      <div className="flex items-center justify-between border-b border-border px-3 py-2.5">
        <button
          type="button"
          aria-label="Previous month"
          onClick={() => shiftMonth(-1)}
          className="rounded-full p-1 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <h2 className="text-sm font-semibold text-foreground">
          <Link
            to="/calendar"
            search={{}}
            aria-label="Open full calendar"
            title="Open full calendar"
            className="relative inline-flex items-center rounded-sm transition-colors hover:bg-secondary hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            {monthLabel}
            <ArrowUpRight aria-hidden="true" className="absolute left-full ml-1 h-3 w-3" />
          </Link>
        </h2>
        <button
          type="button"
          aria-label="Next month"
          onClick={() => shiftMonth(1)}
          className="rounded-full p-1 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      <div className="px-3 py-2.5">
        <div className="grid grid-cols-7 text-center">
          {WEEKDAYS.map((d, i) => (
            <span key={i} className="pb-1 text-[10px] font-semibold uppercase text-muted-foreground">
              {d}
            </span>
          ))}
          {cells.map((c, i) => {
            const key = `${c.year}-${c.month}-${c.day}`;
            const events = EVENTS[key];
            const isToday =
              c.year === TODAY.year && c.month === TODAY.month && c.day === TODAY.day;
            return (
              <button
                key={i}
                type="button"
                disabled={!events}
                title={events ? undefined : c.inMonth ? "No events" : undefined}
                onClick={() => events && setSelected(c)}
                className={`mx-auto flex h-7 w-7 flex-col items-center justify-center rounded-full text-xs transition-colors ${
                  isToday
                    ? "bg-primary font-bold text-primary-foreground"
                    : c.inMonth
                      ? "text-foreground hover:bg-secondary"
                      : "text-muted-foreground/50"
                } ${events && !isToday ? "font-semibold" : ""}`}
              >
                {c.day}
                <span
                  className={`mt-px h-1 w-1 rounded-full ${
                    events ? (isToday ? "bg-primary-foreground" : "bg-primary") : "bg-transparent"
                  }`}
                />
              </button>
            );
          })}
        </div>
        {!monthHasEvents && (
          <p className="pt-2 text-center text-[11px] text-muted-foreground">
            No events scheduled
          </p>
        )}
      </div>

      <Dialog open={!!selected} onOpenChange={(open) => !open && setSelected(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>
              {selected &&
                new Date(
                  Date.UTC(selected.year, selected.month - 1, selected.day)
                ).toLocaleDateString("en-US", {
                  weekday: "long",
                  month: "long",
                  day: "numeric",
                  timeZone: "UTC",
                })}
            </DialogTitle>
            <DialogDescription>
              {selectedEvents.length} event{selectedEvents.length === 1 ? "" : "s"} scheduled
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            {selectedEvents.slice(0, DAY_LIMIT).map((e, i) => (
              <div
                key={`${e.name}-${i}`}
                className="flex items-center justify-between rounded-lg border border-border bg-secondary/50 px-3 py-2"
              >
                <span className="min-w-0 text-sm font-medium text-foreground">{e.name}{e.location && <span className="block text-xs font-normal text-muted-foreground">{e.location}</span>}</span>
                <span className="text-xs text-muted-foreground">{e.time}</span>
              </div>
            ))}
            {selected && selectedEvents.length > DAY_LIMIT && (
              <Link
                to="/calendar"
                search={{ sources: [...defaultCalendarSources(), "context"].join(","), view: "day", date: `${selected.year}-${String(selected.month).padStart(2, "0")}-${String(selected.day).padStart(2, "0")}` }}
                className="block text-center text-xs font-semibold text-primary hover:underline"
              >
                +{selectedEvents.length - DAY_LIMIT} more
              </Link>
            )}
          </div>
          <Button
            variant="outline"
            className="w-full"
            onClick={() => {
              if (!selected) return;
              const date = isoOf(selected);
              setSelected(null);
              navigate({ to: "/calendar", search: { sources: [...defaultCalendarSources(), "context"].join(","), view: "day", date } });
            }}
          >
            Open in Calendar →
          </Button>
        </DialogContent>
      </Dialog>
    </section>
  );
}
