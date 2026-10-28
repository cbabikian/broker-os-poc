import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { useActiveActor } from "../store";
import { getUnit } from "../orgScope";
import { today } from "../dates";
import { useResourcesData } from "./store";
import { myReservations } from "./reservations";
import { dateKey } from "./availability";
import { rangeTime } from "./AvailabilityViews";
import { MyShifts } from "./MyShifts";

export function MyReservations() {
  const actor = useActiveActor(), data = useResourcesData(), bookings = myReservations(data, actor.person.id);
  return <><section className="space-y-6" aria-label="My reservations"><h2 className="text-lg font-semibold">My reservations</h2>{(["Upcoming", "Past", "Cancelled"] as const).map((label) => {
    const list = bookings.filter((b) => label === "Cancelled" ? b.status === "cancelled" : b.status === "confirmed" && (label === "Upcoming" ? new Date(b.end) > today() : new Date(b.end) <= today()));
    return <div key={label}><h2 className="mb-3 text-base font-semibold">{label}</h2>{list.length ? <ul className="divide-y divide-border">{list.map((b) => { const r = data.resources.find((r) => r.id === b.resourceId); if (!r) return null;
      return <li key={b.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div className="min-w-0 text-sm"><p className="font-semibold">{r.name}</p><p className="text-xs text-muted-foreground">{getUnit(actor.org, r.ownerUnitId)?.name} · {new Date(b.start).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })} · {rangeTime(b.start, b.end)}</p><p className="mt-1">{b.status.charAt(0).toUpperCase() + b.status.slice(1)}{b.onBehalfOfPersonId === actor.person.id ? " · Booked for you" : " · You booked this"}</p></div><Button asChild variant="outline" size="sm"><Link to="/calendar/resources/$resourceId" params={{ resourceId: r.id }} search={{ date: dateKey(new Date(b.start)), booking: b.id, view: "day", from: "mine=true", slot: undefined }}>View reservation</Link></Button></li>;
    })}</ul> : <p className="text-sm text-muted-foreground">No {label.toLowerCase()} reservations.</p>}</div>;
  })}</section><MyShifts /></>;
}