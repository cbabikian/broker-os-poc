import { useState } from "react";
import { Ban, Check, CircleDashed, Construction, Hand, UserMinus } from "lucide-react";
import { Btn, Card, Chip, EmptyState, PersonChip, Select } from "@/components/kit";
import {
  completeOffboarding,
  confirmOffboardStep,
  movableDeal,
  runOffboarding,
  setOffboardPlan,
  startOffboarding,
} from "@/domain/actions";
import { dateTime, officeOf, personOf, shortDate } from "@/domain/format";
import { canIn, coversOffice } from "@/domain/permissions";
import { useActor, useData } from "@/domain/store";
import type { Offboarding, Person } from "@/domain/types";
import { TraceTag } from "@/trace/TraceUI";
import { ClassChip } from "./parts";

/** Active agents, and offboarding for the ones leaving (roadmap row 82; critic C7). */
export function AgentsTab() {
  const data = useData();
  const actor = useActor();
  const [leaving, setLeaving] = useState<string | null>(null);
  const agents = data.people.filter((p) => p.role === "agent" && p.id !== "ava");
  const open = data.offboardings.filter((o) => o.status === "open");
  const done = data.offboardings.filter((o) => o.status === "done");
  const openDeals = (id: string) =>
    data.transactions.filter((t) => t.agentId === id && t.status === "active").length;

  return (
    <div className="space-y-4">
      {[...open, ...done].map((o) => (
        <OffboardCard key={o.id} o={o} />
      ))}
      <Card
        title="Agents"
        action={
          <>
            <TraceTag id="offboarding" />
            <span className="text-xs text-muted-foreground">
              {agents.filter((a) => !a.inactive).length} active
            </span>
          </>
        }
        pad={false}
      >
        <table className="w-full text-sm">
          <thead className="border-b border-border text-left text-xs text-muted-foreground">
            <tr>
              <th className="px-4 py-2 font-medium">Agent</th>
              <th className="px-4 py-2 font-medium">Office</th>
              <th className="px-4 py-2 font-medium">Plan</th>
              <th className="px-4 py-2 font-medium">Open deals</th>
              <th />
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {agents.map((a) => {
              const leavingNow = data.offboardings.some(
                (o) => o.personId === a.id && o.status === "open",
              );
              return (
                <tr key={a.id} className={a.inactive ? "opacity-50" : ""}>
                  <td className="px-4 py-2">
                    <PersonChip person={a} sub={a.inactive ? "Former agent" : undefined} />
                  </td>
                  <td className="px-4 py-2">{officeOf(data, a.officeId)?.name}</td>
                  <td className="px-4 py-2 text-muted-foreground">
                    {canIn(actor, "onboarding.sensitive", a.officeId)
                      ? (a.plan ?? "—")
                      : "Restricted"}
                  </td>
                  <td className="px-4 py-2 tabular-nums">{openDeals(a.id)}</td>
                  <td className="px-4 py-2 text-right">
                    {a.inactive ? (
                      <Chip>Offboarded</Chip>
                    ) : leavingNow ? (
                      <Chip tone="warn">Leaving</Chip>
                    ) : canIn(actor, "offboard", a.officeId) ? (
                      <Btn size="sm" variant="ghost" onClick={() => setLeaving(a.id)}>
                        <UserMinus className="size-3.5" /> Offboard
                      </Btn>
                    ) : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>
      {leaving && (
        <StartOffboarding
          person={data.people.find((p) => p.id === leaving)!}
          onDone={() => setLeaving(null)}
        />
      )}
    </div>
  );
}

function StartOffboarding({ person, onDone }: { person: Person; onDone: () => void }) {
  const data = useData();
  // Phase 7 (VRS p152): the managing broker is offered first, so the files stay on record with the brokerage.
  const peers = [
    ...data.people.filter((p) => p.role === "broker" && !p.inactive),
    ...data.people.filter(
      (p) =>
        p.role === "agent" && !p.inactive && p.id !== person.id && p.officeId === person.officeId,
    ),
  ];
  const [reason, setReason] = useState("Joining another brokerage");
  const [lastDay, setLastDay] = useState(data.now.slice(0, 10));
  const [to, setTo] = useState(peers[0]?.id ?? "");
  const open = data.transactions.filter((t) => t.agentId === person.id && t.status === "active");
  const deals = open.filter((t) => movableDeal(t.lane));
  const held = open.length - deals.length;
  return (
    <Card title={`Offboard ${person.name}`}>
      <div className="flex flex-wrap items-center gap-2">
        <input
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          aria-label="Reason"
          className="h-9 min-w-56 flex-1 rounded-full border border-border bg-surface px-3 text-sm"
        />
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          Last day
          <input
            type="date"
            value={lastDay}
            onChange={(e) => setLastDay(e.target.value)}
            className="h-9 rounded-full border border-border bg-surface px-3 text-sm text-foreground"
          />
        </label>
        <Select
          label={`${deals.length} working deals go to`}
          value={to}
          onChange={setTo}
          options={peers.map((p) => ({ value: p.id, label: p.name }))}
        />
        {held > 0 && (
          <span className="text-xs text-muted-foreground">
            {held} in review or approved stay with {person.name.split(" ")[0]}; the broker decides
            the split in Back Office.
          </span>
        )}
        <Btn variant="ghost" onClick={onDone}>
          Cancel
        </Btn>
        <Btn
          disabled={!reason.trim() || (deals.length > 0 && !to)}
          onClick={() => {
            startOffboarding({
              personId: person.id,
              reason: reason.trim(),
              lastDay: new Date(`${lastDay}T17:00:00`).toISOString(),
              ...(to ? { reassignTo: to } : {}),
            });
            onDone();
          }}
        >
          Start offboarding
        </Btn>
      </div>
    </Card>
  );
}

function OffboardCard({ o }: { o: Offboarding }) {
  const data = useData();
  const actor = useActor();
  const p = personOf(data, o.personId);
  const may = canIn(actor, "offboard", o.officeId);
  const pending = o.steps.filter((s) => s.state === "pending").length;
  const settled = o.steps.every((s) => ["done", "manual_done", "not_built"].includes(s.state));
  if (!coversOffice(actor, o.officeId) && actor.role !== "reviewer") return null;
  return (
    <Card
      title={`${o.status === "done" ? "Offboarded" : "Offboarding"}: ${p?.name ?? ""}`}
      action={
        <>
          <TraceTag id="offboarding" />
          <Chip tone={o.status === "done" ? "muted" : "warn"}>Last day {shortDate(o.lastDay)}</Chip>
        </>
      }
    >
      <p className="mb-3 text-sm text-muted-foreground">
        {o.reason} · open deals to {personOf(data, o.reassignTo)?.name ?? "nobody (none open)"} ·
        started by {personOf(data, o.startedBy)?.name}, {dateTime(o.startedAt)}
      </p>
      {o.retainedUntil && (
        <p className="mb-3 rounded-lg bg-secondary/50 px-3 py-2 text-sm" data-testid="retention">
          {o.retainedFiles ?? 0} file(s) kept by the brokerage until {dateTime(o.retainedUntil).split(",")[0]} ({data.settings.retentionYears ?? 5}-year retention, set in your policies).
        </p>
      )}
      {o.status === "open" && may && pending > 0 && <DealPlan o={o} />}
      <ol className="space-y-2.5">
        {o.steps.map((s) => (
          <li key={s.id} className="flex items-start gap-2.5" data-testid={`off-${s.id}`}>
            <span className="mt-0.5">
              {s.state === "done" ? (
                <Check className="size-4 text-ok" />
              ) : s.state === "manual_done" ? (
                <Hand className="size-4 text-ok" />
              ) : s.state === "manual" ? (
                <Hand className="size-4 text-warn" />
              ) : s.state === "not_built" ? (
                <Construction className="size-4 text-muted-foreground" />
              ) : s.state === "revoked" ? (
                <Ban className="size-4 text-urgent" />
              ) : (
                <CircleDashed className="size-4 text-muted-foreground" />
              )}
            </span>
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-1.5 text-sm font-medium">
                {s.label}
                <ClassChip cls={s.cls} />
                {s.state === "done" && s.cls !== "reuse" && <Chip>Simulated</Chip>}
                {s.state === "not_built" && <Chip>Not built</Chip>}
              </p>
              <p className="text-xs text-muted-foreground">
                {s.system} · {s.evidence}
                {s.state === "manual_done" ? ` Done by hand by ${personOf(data, s.by)?.name}.` : ""}
              </p>
              {s.state === "manual" && may && (
                <div className="mt-1.5">
                  <Btn size="sm" variant="outline" onClick={() => confirmOffboardStep(o.id, s.id)}>
                    <Hand className="size-3" /> I did this by hand
                  </Btn>
                </div>
              )}
            </div>
          </li>
        ))}
      </ol>
      {o.status === "open" && may && (
        <div className="mt-4 flex gap-2 border-t border-border pt-3">
          {pending > 0 ? (
            <Btn onClick={() => runOffboarding(o.id)}>Run offboarding ({pending} steps)</Btn>
          ) : (
            <Btn disabled={!settled} onClick={() => completeOffboarding(o.id)}>
              Complete offboarding
            </Btn>
          )}
        </div>
      )}
      {o.status === "open" && !may && (
        <EmptyState title="The office manager or broker runs offboarding" />
      )}
    </Card>
  );
}

/** Phase 3 (Melissa WS @38:43): where the agent is going, and what happens to each open deal. */
function DealPlan({ o }: { o: Offboarding }) {
  const data = useData();
  const deals = data.transactions.filter(
    (t) => t.agentId === o.personId && t.status === "active" && movableDeal(t.lane),
  );
  const held = data.transactions.filter(
    (t) => t.agentId === o.personId && t.status === "active" && !movableDeal(t.lane),
  );
  return (
    <div className="mb-4 space-y-2 rounded-xl border border-border p-3">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-medium">Going to</span>
        <input
          aria-label="Where the agent is going"
          defaultValue={o.destination ?? ""}
          onBlur={(e) => setOffboardPlan(o.id, { destination: e.target.value })}
          placeholder="Brokerage, retiring, leaving real estate…"
          className="h-8 min-w-56 flex-1 rounded-full border border-border bg-surface px-3 text-xs"
        />
        <TraceTag id="offboard-deals" />
      </div>
      {deals.length > 0 && (
        <ul className="divide-y divide-border text-sm">
          {deals.map((t) => (
            <li key={t.id} className="flex flex-wrap items-center gap-2 py-1.5">
              <span className="min-w-0 flex-1">
                {t.address}
                <span className="block text-xs text-muted-foreground">
                  {t.ref} · {t.side} · {t.phase.replace("_", "-")}
                </span>
              </span>
              <select
                aria-label={`What happens to ${t.address}`}
                value={o.dealPlan?.[t.id] ?? "reassign"}
                onChange={(e) =>
                  setOffboardPlan(o.id, {
                    txId: t.id,
                    choice: e.target.value as "reassign" | "release" | "agent_closes",
                  })
                }
                className="h-8 rounded-full border border-border bg-surface px-2 text-xs"
              >
                <option value="reassign">
                  Keep: move to {personOf(data, o.reassignTo)?.name ?? "receiving agent"}
                </option>
                <option value="release">Release to the agent (leaves our pipeline)</option>
                <option value="agent_closes">Agent closes it here</option>
              </select>
            </li>
          ))}
        </ul>
      )}
      {held.length > 0 && (
        <p className="text-xs text-muted-foreground">
          {held.length} deal(s) already submitted or approved stay with the agent of record; the
          broker settles pay in Back Office.
        </p>
      )}
    </div>
  );
}
