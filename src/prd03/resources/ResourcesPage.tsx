import { useRef } from "react";
import { getRouteApi, Link } from "@tanstack/react-router";
import { Search, SlidersHorizontal, X, DoorOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useActingActor, useViewingContext } from "../HomeStateProvider";
import { getUnit } from "../orgScope";
import { useResourcesData } from "./store";
import { visibleShiftData } from "./roster";
import { useResourcesWithHolds } from "./useHolds";
import { RESOURCE_KIND_LABELS } from "./types";
import { emptyResourceSearch, filterResources, resourceCounts, visibleResources, type ResourceSearch } from "./hub";
import { ResourceCard } from "./ResourceCard";
import { ResourceDrawer } from "./ResourceDrawer";
import { MyReservations } from "./MyReservations";
import { configurableUnits } from "./manage";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

const route = getRouteApi("/calendar_/resources");

export function ResourcesPage() {
  const actor = useActingActor();
  const [contextId] = useViewingContext();
  const data = visibleShiftData(useResourcesWithHolds(), actor);
  const search = route.useSearch();
  const navigate = route.useNavigate();
  const openedHere = useRef(false);
  const resources = visibleResources(data, actor, contextId);
  const counts = resourceCounts(resources);
  const matches = filterResources(resources, data, actor, contextId, search);
  const owners = actor.org.units.filter((u) => resources.some((r) => r.ownerUnitId === u.id));
  const selected = resources.find((r) => r.id === search.resource);
  const update = (patch: Partial<ResourceSearch>) => { void navigate({ search: (prev) => ({ ...prev, ...patch }), replace: true }); };
  const openResource = (id: string) => { openedHere.current = true; void navigate({ search: (prev) => ({ ...prev, resource: id }) }); };
  const closeResource = () => {
    if (openedHere.current) { openedHere.current = false; window.history.back(); }
    else update({ resource: undefined });
  };
  const chip = search.chip === "open" || search.chip === "shift" ? search.chip : "all";
  const filtered = Boolean(search.q || search.chip || search.type || search.owner || search.available || search.eligible);
  return <div className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-2xl font-bold text-foreground">Reservations &amp; Resources</h1>{configurableUnits(actor).length > 0 && <Button asChild variant="outline" size="sm"><Link to="/calendar/resources/manage">Manage resources</Link></Button>}</div>
    <Tabs value={search.mine ? "mine" : "resources"} onValueChange={(v) => update({ mine: v === "mine" ? true : undefined, resource: undefined })}><TabsList className="h-auto flex-wrap"><TabsTrigger value="resources">Resources</TabsTrigger><TabsTrigger value="mine">My reservations and shifts</TabsTrigger></TabsList></Tabs>
    {search.mine ? <MyReservations /> : <>
    <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
      <span>Resources shown for: {getUnit(actor.org, contextId)?.name ?? contextId}</span>
      <Button asChild variant="link" size="sm" className="h-auto p-0"><Link to="/">Change view</Link></Button>
    </div>
    <div className="flex flex-wrap gap-2" aria-label="Reservation types">{([['all', 'All Resources'], ['open', 'Open Reservations'], ['shift', 'Shift-Based Reservations']] as const).map(([value, label]) => <Button key={value} size="sm" variant={chip === value ? "secondary" : "outline"} aria-pressed={chip === value} onClick={() => update({ chip: value === "all" ? undefined : value })} className={chip === value ? "border border-primary/30 bg-accent text-accent-foreground" : ""}>{label}<span className="ml-1 text-xs tabular-nums">{counts[value]}</span></Button>)}</div>
    <div className="space-y-3 border-y border-border py-4">
      <div className="grid gap-3 lg:grid-cols-[minmax(180px,1fr)_170px_230px]">
        <div className="relative"><Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" aria-hidden="true" /><Input aria-label="Search resources" placeholder="Search resources" className="pl-9" value={search.q ?? ""} onChange={(e) => update({ q: e.target.value || undefined })} /></div>
        <Select value={search.type && search.type in RESOURCE_KIND_LABELS ? search.type : "all"} onValueChange={(type) => update({ type: type === "all" ? undefined : type })}><SelectTrigger aria-label="Resource type"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All types</SelectItem>{Object.entries(RESOURCE_KIND_LABELS).map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectContent></Select>
        <Select value={search.owner ?? "all"} onValueChange={(owner) => update({ owner: owner === "all" ? undefined : owner })}><SelectTrigger aria-label="Owning unit"><SelectValue placeholder="All owning units" /></SelectTrigger><SelectContent><SelectItem value="all">All owning units</SelectItem>{owners.map((u) => <SelectItem key={u.id} value={u.id}>{u.name}</SelectItem>)}</SelectContent></Select>
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3 text-xs">
        <SlidersHorizontal className="size-4 text-muted-foreground" aria-hidden="true" />
        <label className="flex cursor-pointer items-center gap-2"><Checkbox checked={Boolean(search.available)} onCheckedChange={(v) => update({ available: v === true ? true : undefined })} />Available now</label>
        <label className="flex cursor-pointer items-center gap-2"><Checkbox checked={Boolean(search.eligible)} onCheckedChange={(v) => update({ eligible: v === true ? true : undefined })} />I can reserve or sign up</label>
        {filtered && <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => { void navigate({ search: emptyResourceSearch(), replace: true }); }}><X className="size-3.5" />Clear filters</Button>}
        <span className="ml-auto text-muted-foreground" aria-live="polite">{matches.length} {matches.length === 1 ? "resource" : "resources"}</span>
      </div>
    </div>
    {matches.length ? <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,240px),1fr))] gap-4">{matches.map((r) => <ResourceCard key={r.id} resource={r} data={data} actor={actor} contextId={contextId} onOpen={() => openResource(r.id)} />)}</div>
      : <div className="py-16 text-center"><DoorOpen className="mx-auto mb-3 size-8 text-muted-foreground" /><h2 className="font-semibold">{resources.length ? "No matching resources" : "No resources in this view"}</h2><p className="mt-2 text-sm text-muted-foreground">{resources.length ? "No resources match your selected filters." : "No resources are available for this organizational view."}</p>{resources.length ? <Button variant="link" onClick={() => { void navigate({ search: emptyResourceSearch(), replace: true }); }}>Clear filters</Button> : <Button variant="link" asChild><Link to="/">Change view</Link></Button>}</div>}
    <ResourceDrawer resource={selected} data={data} actor={actor} contextId={contextId} requested={Boolean(search.resource)} onClose={closeResource} />
    </>}
  </div>;
}