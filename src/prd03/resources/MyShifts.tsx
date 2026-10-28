import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { useActiveActor } from "../store";
import { today } from "../dates";
import { getUnit } from "../orgScope";
import { useResourcesData } from "./store";
import { myShifts } from "./shifts";
import { dateKey, slotKey } from "./availability";

export function MyShifts() {
  const actor = useActiveActor(), data = useResourcesData(), shifts = myShifts(data, actor.person.id);
  return <section aria-label="My shifts" className="space-y-4 border-t border-border pt-6"><h2 className="text-lg font-semibold">My shifts</h2>{(["Upcoming", "Past", "Released"] as const).map((label) => {
    const list = shifts.filter((s) => { const assigned = s.assignedPersonIds.includes(actor.person.id); return label === "Released" ? !assigned : assigned && (label === "Upcoming" ? new Date(s.end) > today() : new Date(s.end) <= today()); });
    return <div key={label}><h3 className="mb-2 text-sm font-semibold">{label}</h3>{list.length ? <ul className="divide-y divide-border">{list.map((s) => { const r = data.resources.find((r) => r.id === s.resourceId); if (!r) return null; return <li key={slotKey(s)} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"><div><p className="font-semibold">{r.name}</p><p className="text-xs text-muted-foreground">{getUnit(actor.org, r.ownerUnitId)?.name} · {new Date(s.start).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })} · {new Date(s.start).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })} – {new Date(s.end).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}</p><p>{label === "Released" ? "Released" : s.status === "cancelled" ? "Cancelled" : "You're on shift"}</p></div><Button asChild variant="outline" size="sm"><Link to="/calendar/resources/$resourceId" params={{ resourceId: r.id }} search={{ date: dateKey(new Date(s.start)), slot: slotKey(s), view: "week", from: "mine=true", booking: undefined }}>View shift</Link></Button></li>; })}</ul> : <p className="text-sm text-muted-foreground">No {label.toLowerCase()} shifts.</p>}</div>;
  })}</section>;
}