import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { FoundationShell } from "@/v3/components/foundation/FoundationShell";
import { Card, Chip, PageHeader, Segmented, type Tone } from "@/v3/components/kit";
import { brokerOSOn, visibleTransactions } from "@/v3/domain/permissions";
import { useActor, useData, useSession } from "@/v3/domain/store";
import type { CalendarEvent } from "@/v3/domain/types";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/v3/calendar")({
  head: () => ({ meta: [{ title: "Calendar | Foundation" }] }),
  component: CalendarPage,
});

const KIND: Record<CalendarEvent["kind"], { label: string; tone: Tone; dot: string }> = {
  deal: { label: "Closing", tone: "info", dot: "bg-info" },
  office: { label: "Office", tone: "ok", dot: "bg-ok" },
  training: { label: "Training", tone: "brand", dot: "bg-brand" },
};

function CalendarPage() {
  const data = useData();
  const actor = useActor();
  const { client } = useSession();
  const [view, setView] = useState<"month" | "agenda">("month");
  const [kinds, setKinds] = useState<Record<CalendarEvent["kind"], boolean>>({
    deal: true,
    office: true,
    training: true,
  });
  const now = new Date(data.now);
  const [cursor, setCursor] = useState(new Date(now.getFullYear(), now.getMonth(), 1));

  // Deal dates follow the deals you can see; office/training events show in brokerage context.
  const myTx = new Set(visibleTransactions(data, actor, client).map((t) => t.id));
  const events = data.events
    .filter((e) => kinds[e.kind])
    .filter((e) =>
      e.kind === "deal"
        ? e.txId && myTx.has(e.txId)
        : client === "brokerage" || brokerOSOn(data, client),
    )
    .sort((a, b) => a.start.localeCompare(b.start));

  const first = new Date(cursor);
  const startPad = first.getDay();
  const daysInMonth = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0).getDate();
  const cells = Array.from({ length: Math.ceil((startPad + daysInMonth) / 7) * 7 }, (_, i) => {
    const d = new Date(cursor.getFullYear(), cursor.getMonth(), i - startPad + 1);
    return d;
  });
  const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();

  return (
    <FoundationShell>
      <PageHeader
        icon={CalendarDays}
        title="Calendar"
        subtitle="Deal dates from Transact alongside office events and training."
        actions={
          <Segmented
            value={view}
            onChange={setView}
            options={[
              { value: "month", label: "Month" },
              { value: "agenda", label: "Agenda" },
            ]}
          />
        }
      />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {(Object.keys(KIND) as CalendarEvent["kind"][]).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setKinds((s) => ({ ...s, [k]: !s[k] }))}
            className={cn(
              "flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium",
              kinds[k]
                ? "border-border bg-surface"
                : "border-transparent bg-secondary text-muted-foreground line-through",
            )}
          >
            <span className={cn("size-2 rounded-full", KIND[k].dot)} />
            {KIND[k].label}
          </button>
        ))}
        <Link
          to="/v3/p/$"
          params={{ _splat: "calendar/reservations" }}
          className="ml-auto text-xs font-medium text-primary hover:underline"
        >
          Reservations & shifts →
        </Link>
      </div>

      {view === "month" ? (
        <Card
          pad={false}
          title={cursor.toLocaleDateString("en-US", { month: "long", year: "numeric" })}
          action={
            <>
              <button
                aria-label="Previous month"
                className="rounded-full p-1 hover:bg-secondary"
                onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))}
              >
                <ChevronLeft className="size-4" />
              </button>
              <button
                aria-label="Next month"
                className="rounded-full p-1 hover:bg-secondary"
                onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))}
              >
                <ChevronRight className="size-4" />
              </button>
            </>
          }
        >
          <div className="grid grid-cols-7 border-b border-border text-center text-[11px] font-semibold uppercase text-muted-foreground">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
              <div key={d} className="py-2">
                {d}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {cells.map((d, i) => {
              const dayEvents = events.filter((e) => sameDay(new Date(e.start), d));
              const inMonth = d.getMonth() === cursor.getMonth();
              return (
                <div
                  key={i}
                  className={cn(
                    "min-h-24 border-b border-r border-border p-1.5",
                    !inMonth && "bg-secondary/40",
                  )}
                >
                  <div
                    className={cn(
                      "mb-1 flex size-6 items-center justify-center rounded-full text-xs",
                      sameDay(d, now)
                        ? "bg-primary font-bold text-primary-foreground"
                        : inMonth
                          ? "text-foreground"
                          : "text-muted-foreground",
                    )}
                  >
                    {d.getDate()}
                  </div>
                  <div className="space-y-0.5">
                    {dayEvents.slice(0, 3).map((e) => (
                      <EventPill key={e.id} e={e} />
                    ))}
                    {dayEvents.length > 3 && (
                      <p className="px-1 text-[10px] text-muted-foreground">
                        +{dayEvents.length - 3} more
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      ) : (
        <Card pad={false}>
          <ul className="divide-y divide-border">
            {events
              .filter((e) => new Date(e.start) >= new Date(now.toDateString()))
              .map((e) => (
                <li key={e.id} className="flex items-center gap-4 px-4 py-3">
                  <div className="w-20 shrink-0 text-xs text-muted-foreground">
                    {new Date(e.start).toLocaleDateString("en-US", {
                      weekday: "short",
                      month: "short",
                      day: "numeric",
                    })}
                  </div>
                  <div className="min-w-0 flex-1">
                    <EventTitle e={e} />
                    {e.location && <p className="text-xs text-muted-foreground">{e.location}</p>}
                  </div>
                  <Chip tone={KIND[e.kind].tone}>{KIND[e.kind].label}</Chip>
                </li>
              ))}
          </ul>
        </Card>
      )}
    </FoundationShell>
  );
}

function EventTitle({ e }: { e: CalendarEvent }) {
  return e.txId ? (
    <Link
      to="/v3/transactions/$txId"
      params={{ txId: e.txId }}
      search={{}}
      className="text-sm font-medium hover:text-primary hover:underline"
    >
      {e.title}
    </Link>
  ) : (
    <span className="text-sm font-medium">{e.title}</span>
  );
}

function EventPill({ e }: { e: CalendarEvent }) {
  const cls = cn("block truncate rounded px-1.5 py-0.5 text-[11px] font-medium", {
    "bg-info-soft text-info": e.kind === "deal",
    "bg-ok-soft text-ok": e.kind === "office",
    "bg-brand-soft text-brand": e.kind === "training",
  });
  return e.txId ? (
    <Link
      to="/v3/transactions/$txId"
      params={{ txId: e.txId }}
      search={{}}
      className={cls}
      title={e.title}
    >
      {e.title.replace("Closing · ", "")}
    </Link>
  ) : (
    <span className={cls} title={e.title}>
      {e.title}
    </span>
  );
}
