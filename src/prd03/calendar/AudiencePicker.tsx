import { useState } from "react";
import { Search, TriangleAlert, X } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import type { Audience, Org, OrgUnit, Person, Prd03Data } from "../types";
import { getChildren, getRoot, getUnit } from "../orgScope";
import { audienceMembers } from "../events/rsvp";

const ROLE_CHIPS = [
  { id: "agent", label: "Agents" },
  { id: "staff", label: "Staff" },
  { id: "office_manager", label: "Office managers" },
];

/**
 * Org-aware audience picker shared by events (and later tasks, polls, reservation access).
 * `selectable(unitId)` returns null when allowed, or the permission helper's reason when not.
 */
export function AudiencePicker({ value, onChange, data, selectable, error }: {
  value: Audience;
  onChange: (a: Audience) => void;
  data: Pick<Prd03Data, "org" | "people" | "roleAssignments">;
  selectable: (unitId: string) => string | null;
  error?: string | undefined;
}) {
  const [q, setQ] = useState("");
  const root = getRoot(data.org);
  const members = audienceMembers(data, value);
  const offices = new Set(members.map((p) => p.homeUnitId)).size;
  const toggleUnit = (id: string) => onChange({ ...value, unitIds: value.unitIds.includes(id) ? value.unitIds.filter((x) => x !== id) : [...value.unitIds, id] });
  const toggleRole = (id: string) => {
    const cur = value.jobRoles ?? [];
    const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
    const { jobRoles: _j, ...rest } = value;
    onChange(next.length ? { ...rest, jobRoles: next } : rest);
  };
  const setPeople = (ids: string[]) => { const { personIds: _p, ...rest } = value; onChange(ids.length ? { ...rest, personIds: ids } : rest); };
  const picked = (value.personIds ?? []).map((id) => data.people.find((p) => p.id === id)).filter(Boolean) as Person[];
  const matches = q.trim() ? data.people.filter((p) => p.name.toLowerCase().includes(q.trim().toLowerCase()) && !value.personIds?.includes(p.id)).slice(0, 6) : [];

  return (
    <TooltipProvider delayDuration={150}>
      <div className="space-y-4">
        <div>
          <p className="mb-2 text-sm font-semibold text-foreground">Who is it for?</p>
          <div className="rounded-lg border border-border bg-card p-2">
            {root && <UnitNode org={data.org} unit={root} depth={0} value={value} toggle={toggleUnit} selectable={selectable} />}
          </div>
          <div className="mt-2 flex items-center gap-2">
            <Switch id="aud-below" checked={value.includeBelow} onCheckedChange={(v) => onChange({ ...value, includeBelow: v })} />
            <Label htmlFor="aud-below" className="text-sm font-normal">Include everything below</Label>
          </div>
        </div>

        <div>
          <p className="mb-2 text-sm font-semibold text-foreground">Narrow by <span className="font-normal text-muted-foreground">(optional)</span></p>
          <div className="flex flex-wrap gap-1.5">
            {ROLE_CHIPS.map((r) => <Chip key={r.id} on={!!value.jobRoles?.includes(r.id)} onClick={() => toggleRole(r.id)}>{r.label}</Chip>)}
            <Chip on={!!value.newAgentsOnly} onClick={() => { const { newAgentsOnly: _n, ...rest } = value; onChange(value.newAgentsOnly ? rest : { ...rest, newAgentsOnly: true }); }}>New agents (under 12 months)</Chip>
          </div>
          <div className="relative mt-3">
            <Search className="absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Add specific people" className="h-9 pl-8 text-sm" aria-label="Add specific people" />
            {matches.length > 0 && (
              <ul className="absolute z-20 mt-1 w-full overflow-hidden rounded-lg border border-border bg-popover shadow-md">
                {matches.map((p) => (
                  <li key={p.id}>
                    <button type="button" onClick={() => { setPeople([...(value.personIds ?? []), p.id]); setQ(""); }} className="flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-secondary">
                      <span>{p.name}</span><span className="text-xs text-muted-foreground">{getUnit(data.org, p.homeUnitId)?.name.replace(/ Office$/, "")}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {picked.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {picked.map((p) => (
                <span key={p.id} className="inline-flex items-center gap-1 rounded-full border border-border bg-secondary px-2.5 py-0.5 text-xs text-foreground">
                  {p.name}
                  <button type="button" aria-label={`Remove ${p.name}`} onClick={() => setPeople((value.personIds ?? []).filter((x) => x !== p.id))} className="rounded-full p-0.5 hover:bg-background"><X className="size-3" /></button>
                </span>
              ))}
            </div>
          )}
        </div>

        <div className={cn("rounded-lg border px-3 py-2 text-sm", members.length ? "border-border bg-secondary/40 text-foreground" : "border-warn/40 bg-warn-soft text-foreground")}>
          {members.length
            ? <>Estimated audience: <b>{members.length} {members.length === 1 ? "person" : "people"}</b> across {offices} {offices === 1 ? "office" : "offices"}</>
            : <span className="flex items-center gap-1.5"><TriangleAlert className="size-4 text-warn" /> No one matches this audience yet.</span>}
        </div>
        {error && <p className="text-xs font-medium text-urgent">{error}</p>}
      </div>
    </TooltipProvider>
  );
}

function UnitNode({ org, unit, depth, value, toggle, selectable }: { org: Org; unit: OrgUnit; depth: number; value: Audience; toggle: (id: string) => void; selectable: (id: string) => string | null }) {
  const reason = selectable(unit.id);
  const row = (
    <label className={cn("flex items-center gap-2 rounded-md px-2 py-1.5 text-sm", reason ? "cursor-not-allowed text-muted-foreground" : "cursor-pointer hover:bg-secondary")} style={{ paddingLeft: 8 + depth * 18 }}>
      <Checkbox checked={value.unitIds.includes(unit.id)} disabled={!!reason} onCheckedChange={() => toggle(unit.id)} aria-label={unit.name} />
      <span>{unit.name}</span>
    </label>
  );
  return (
    <>
      {reason ? <Tooltip><TooltipTrigger asChild><div>{row}</div></TooltipTrigger><TooltipContent>{reason}</TooltipContent></Tooltip> : row}
      {getChildren(org, unit.id).map((c) => <UnitNode key={c.id} org={org} unit={c} depth={depth + 1} value={value} toggle={toggle} selectable={selectable} />)}
    </>
  );
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick}
      className={cn("rounded-full border px-3 py-1 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        on ? "border-primary bg-primary/10 text-primary" : "border-border bg-card text-foreground hover:bg-secondary")}>{children}</button>
  );
}
