import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ListChecks, Lock, Plus, Trash2 } from "lucide-react";
import { PoliciesPanel } from "@/features/story/PoliciesPanel";
import { FoundationShell } from "@/components/foundation/FoundationShell";
import {
  BrokerOSTag,
  Btn,
  Card,
  Chip,
  EmptyState,
  PageHeader,
  Segmented,
  Select,
} from "@/components/kit";
import {
  addBrokerageRule,
  addChecklistItem,
  removeBrokerageRule,
  removeChecklistItem,
} from "@/domain/actions";
import { TraceTag } from "@/trace/TraceUI";
import { ImportView } from "@/features/checklists/ImportView";
import { StandingWaiversPanel } from "@/features/checklists/StandingWaivers";
import { activeWaivers } from "@/domain/requirements";
import { SIDE_LABEL } from "@/domain/format";
import { brokerOSOn, can } from "@/domain/permissions";
import { allRules, CONDITION_BECAUSE, CONDITION_UNLESS, LEVEL_LABEL, PHASE_LABEL, checklistLevel } from "@/domain/requirements";
import { officeOf } from "@/domain/format";
import { useActor, useData, useSession } from "@/domain/store";
import type { ConditionKey, Phase, RuleItem, RuleLevel, Side, TxType } from "@/domain/types";

export const Route = createFileRoute("/checklists")({
  head: () => ({ meta: [{ title: "Checklists | Transact" }] }),
  component: ChecklistsPage,
});

const COMBOS: { value: string; label: string; type: TxType; side: Side }[] = [
  { value: "sale-buyer", label: "Sale · Buyer", type: "sale", side: "buyer" },
  { value: "sale-seller", label: "Sale · Seller", type: "sale", side: "seller" },
  { value: "lease-tenant", label: "Lease · Tenant", type: "lease", side: "tenant" },
  { value: "lease-landlord", label: "Lease · Landlord", type: "lease", side: "landlord" },
];

function ChecklistsPage() {
  const data = useData();
  const actor = useActor();
  const { client } = useSession();
  const [combo, setCombo] = useState("sale-buyer");
  const [adding, setAdding] = useState(false);
  const [view, setView] = useState<"rules" | "import" | "waivers">("rules");
  const c = COMBOS.find((x) => x.value === combo)!;
  const on = brokerOSOn(data, client);

  if (!on || !can(actor, "rules.manage"))
    return (
      <FoundationShell>
        <PageHeader eyebrow="Transact" icon={ListChecks} title="Checklists" />
        <Card>
          <EmptyState
            title={
              on ? "You don't manage compliance rules" : "Compliance rules come with Broker OS"
            }
            body={
              on
                ? "Compliance reviewers and the managing broker maintain checklists."
                : "Light Transact uses simple office checklists. Broker OS adds Texas state defaults, brokerage additions, phase timing and exemptions."
            }
          />
        </Card>
      </FoundationShell>
    );

  const rules = allRules(data).filter((r) => r.txType === c.type && r.side === c.side && r.source !== "agent");
  const phases = Array.from(new Set(rules.map((r) => r.phase)));
  const stateCount = rules.filter((r) => r.source === "state").length;
  const added = rules.filter((r) => r.source === "brokerage" || r.source === "office").length;
  const conditional = rules.filter((r) => r.when || r.unless).length;

  return (
    <FoundationShell>
      <PageHeader
        eyebrow="Transact"
        icon={ListChecks}
        title="Checklists"
        subtitle="Texas defaults come locked from the state profile; Summit layers its own requirements on top."
        actions={
          <>
            <BrokerOSTag />
            {view === "rules" && (
              <Btn onClick={() => setAdding((v) => !v)}>
                <Plus className="size-4" /> Add requirement
              </Btn>
            )}
          </>
        }
      />
      <PoliciesPanel />
      <div className="mb-4">
        <Segmented
          value={view}
          onChange={setView}
          options={[
            { value: "rules", label: "Requirements & steps" },
            { value: "import", label: "Import", ...(data.imports?.length ? { count: data.imports.length } : {}) },
            // Lab 4a-exploratory H4 (hypothesis).
            { value: "waivers", label: "Standing waivers", count: activeWaivers(data).length },
          ]}
        />
      </div>
      {view === "import" ? (
        <ImportView />
      ) : view === "waivers" ? (
        <StandingWaiversPanel />
      ) : (
      <>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Segmented
          value={combo}
          onChange={setCombo}
          options={COMBOS.map((x) => ({ value: x.value, label: x.label }))}
        />
        <span className="text-sm text-muted-foreground">
          {stateCount} Texas defaults · {added} Summit additions · {conditional} conditional
        </span>
        <TraceTag id="checklist-rules" />
      </div>
      {adding && <AddRule type={c.type} side={c.side} onDone={() => setAdding(false)} />}
      <div className="space-y-4">
        {phases.map((p) => (
          <Card key={p} title={PHASE_LABEL[p]} pad={false}>
            <ul className="divide-y divide-border">
              {rules
                .filter((r) => r.phase === p)
                .map((r) => (
                  <RuleRow key={r.id} r={r} />
                ))}
            </ul>
          </Card>
        ))}
      </div>
      <p className="mt-4 text-xs text-muted-foreground">
        Source: 1,415 Texas Workspace profiles (Aug 2026). Items shown are required or suggested by
        at least half of them. Conditions (financing, HOA, pre-1978, flood zone…) are a POC mapping
        of Workspace's unlabelled Flags column — confirm with Aaron. New in 4a: a modifier can also
        switch an item off (land, manufactured home, in-house), office additions can be mandatory,
        and agents add their own steps on a deal.
      </p>
      <BrokerChecklistEditor c={c} />
      </>
      )}
    </FoundationShell>
  );
}

function RuleRow({ r }: { r: RuleItem }) {
  const data = useData();
  const actor = useActor();
  const canRemove = !r.mandatory || can(actor, "review.mandatory");
  return (
    <li className="flex flex-wrap items-center gap-2 px-4 py-2.5 text-sm">
      {r.source === "state" ? (
        <Lock className="size-3.5 text-muted-foreground" />
      ) : (
        <span className="size-3.5 rounded-full bg-brand" />
      )}
      <span className="min-w-0 flex-1">{r.title}</span>
      {r.when && <Chip tone="info">if {CONDITION_BECAUSE[r.when]?.toLowerCase() ?? r.when}</Chip>}
      {r.unless?.map((k) => (
        <Chip key={k} tone="info">
          {CONDITION_UNLESS[k]?.toLowerCase() ?? `not when ${k}`}
        </Chip>
      ))}
      {r.exemptible && <Chip tone="warn">Exemptible</Chip>}
      {r.mandatory && <Chip tone="warn">Mandatory</Chip>}
      {r.officeId && <Chip>{officeOf(data, r.officeId)?.name}</Chip>}
      <Chip tone={r.level === "required" ? "urgent" : "muted"}>{LEVEL_LABEL[r.level]}</Chip>
      {r.source === "state" ? (
        <span className="w-28 text-right text-xs text-muted-foreground">
          {Math.round((r.adoption ?? 0) * 100)}% of TX brokerages
        </span>
      ) : (
        <span className="flex w-28 items-center justify-end gap-2">
          <span className="text-xs font-medium text-brand">Summit</span>
          <button
            type="button"
            aria-label="Remove requirement"
            disabled={!canRemove}
            title={canRemove ? "" : "Office-mandatory: only the managing broker can remove it"}
            onClick={() => removeBrokerageRule(r.id)}
            className="text-muted-foreground hover:text-urgent disabled:opacity-40"
          >
            <Trash2 className="size-4" />
          </button>
        </span>
      )}
    </li>
  );
}

const MODIFIERS: Array<{ value: ConditionKey | ""; label: string }> = [
  { value: "", label: "Every deal" },
  { value: "land", label: "Unimproved land" },
  { value: "manufactured", label: "Manufactured home" },
  { value: "inHouse", label: "In-house deal" },
  { value: "financed", label: "Buyer financing" },
  { value: "hoa", label: "HOA" },
  { value: "floodZone", label: "Flood zone" },
];

function AddRule({ type, side, onDone }: { type: TxType; side: Side; onDone: () => void }) {
  const data = useData();
  const actor = useActor();
  const [title, setTitle] = useState("");
  const [phase, setPhase] = useState<Phase>("contract");
  const [level, setLevel] = useState<RuleLevel>("required");
  const [when, setWhen] = useState<ConditionKey | "">("");
  const [unless, setUnless] = useState<ConditionKey | "">("");
  const [officeId, setOfficeId] = useState<string>("");
  const [mandatory, setMandatory] = useState(false);
  const canMandatory = can(actor, "review.mandatory");
  return (
    <Card
      className="mb-4"
      title={`New Summit requirement · ${type === "sale" ? "Sale" : "Lease"} · ${SIDE_LABEL[side]}`}
    >
      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!title.trim()) return;
          addBrokerageRule({
            title: title.trim(),
            txType: type,
            side,
            phase,
            level,
            docType: "Collateral",
            exemptible: false,
            ...(when ? { when } : {}),
            ...(unless ? { unless: [unless] } : {}),
            ...(officeId ? { officeId } : {}),
            ...(mandatory && canMandatory ? { mandatory: true } : {}),
          });
          onDone();
        }}
      >
        <input
          autoFocus
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Document name, e.g. Summit Referral Agreement"
          className="h-9 min-w-72 flex-1 rounded-full border border-border bg-surface px-3 text-sm outline-none focus:ring-2 focus:ring-ring/30"
        />
        <Select
          label="Phase"
          value={phase}
          onChange={setPhase}
          options={(["start", "contract", "pre_closing", "post_closing"] as Phase[]).map((p) => ({
            value: p,
            label: PHASE_LABEL[p],
          }))}
        />
        <Select
          label="Level"
          value={level}
          onChange={setLevel}
          options={[
            { value: "required", label: "Required" },
            { value: "recommended", label: "Suggested" },
            { value: "optional", label: "Optional" },
          ]}
        />
        <Select label="Applies when" value={when} onChange={(v: ConditionKey | "") => setWhen(v)} options={MODIFIERS} />
        <Select
          label="Not when"
          value={unless}
          onChange={(v: ConditionKey | "") => setUnless(v)}
          options={MODIFIERS.map((m) => (m.value === "" ? { value: "" as const, label: "—" } : m))}
        />
        <Select
          label="Office"
          value={officeId}
          onChange={setOfficeId}
          options={[{ value: "", label: "All offices" }, ...data.offices.map((o) => ({ value: o.id, label: o.name }))]}
        />
        {canMandatory && (
          <label className="flex items-center gap-1.5 text-xs">
            <input type="checkbox" checked={mandatory} onChange={(e) => setMandatory(e.target.checked)} />
            Mandatory: only the managing broker can remove or waive it
          </label>
        )}
        <Btn type="submit">Add</Btn>
      </form>
      <p className="mt-2 text-xs text-muted-foreground">
        Applies to every matching deal immediately{officeId ? ` in ${officeOf(data, officeId)?.name}` : ", across all offices"}.
        {when ? ` Only when: ${CONDITION_BECAUSE[when]?.toLowerCase()}.` : ""}
        {unless ? ` Switched off: ${CONDITION_UNLESS[unless]?.toLowerCase()}.` : ""}
      </p>
    </Card>
  );
}

/** Phase 3 (Melissa WS @24:09–29:17): Summit's own steps, not documents, by phase. */
function BrokerChecklistEditor({ c }: { c: { type: TxType; side: Side; label: string } }) {
  const data = useData();
  const actor = useActor();
  const [title, setTitle] = useState("");
  const [phase, setPhase] = useState<Phase>("contract");
  const [req, setReq] = useState<RuleLevel>("recommended");
  const [when, setWhen] = useState<ConditionKey | "">("");
  const manage = can(actor, "rules.manage");
  const items = data.brokerChecklist.filter(
    (i) =>
      i.source !== "agent" &&
      (i.txType === "any" || i.txType === c.type) &&
      (i.side === "any" || i.side === c.side),
  );
  const own = data.brokerChecklist.filter((i) => i.source === "agent").length;
  return (
    <Card
      title={`Summit checklist · ${c.label}`}
      className="mt-4"
      action={
        <span className="flex items-center gap-1">
          <BrokerOSTag />
          <TraceTag id="broker-checklist" />
        </span>
      }
    >
      <p className="mb-3 text-xs text-muted-foreground">
        Things agents do, not documents they upload: marketing steps, who to tell, what to book.
        Each phase shows its own items on the deal's Checklist tab. Required items due by the
        current phase count toward submission.
      </p>
      <ul className="divide-y divide-border text-sm">
        {items.map((i) => (
          <li key={i.id} className="flex items-center gap-2 py-2">
            <span className="w-28 shrink-0 text-xs text-muted-foreground">
              {PHASE_LABEL[i.phase]}
            </span>
            <span className="min-w-0 flex-1">{i.title}</span>
            {i.dueBeforeClosing !== undefined && (
              <span className="text-xs text-muted-foreground">
                {i.dueBeforeClosing} days before closing
              </span>
            )}
            {i.when && <Chip tone="info">if {CONDITION_BECAUSE[i.when]?.toLowerCase() ?? i.when}</Chip>}
            {i.unless?.map((k) => (
              <Chip key={k} tone="info">
                {CONDITION_UNLESS[k]?.toLowerCase() ?? `not when ${k}`}
              </Chip>
            ))}
            {i.mandatory && <Chip tone="warn">Mandatory</Chip>}
            {i.officeId && <Chip>{officeOf(data, i.officeId)?.name}</Chip>}
            <Chip tone={checklistLevel(i) === "required" ? "info" : "muted"}>
              {LEVEL_LABEL[checklistLevel(i)]}
            </Chip>
            {i.txType === "any" && i.side === "any" && <Chip>All deals</Chip>}
            {manage && (
              <button
                type="button"
                aria-label={`Remove ${i.title}`}
                disabled={Boolean(i.mandatory) && !can(actor, "review.mandatory")}
                onClick={() => removeChecklistItem(i.id)}
                className="text-muted-foreground hover:text-urgent disabled:opacity-40"
              >
                <Trash2 className="size-4" />
              </button>
            )}
          </li>
        ))}
      </ul>
      {manage && (
        <form
          className="mt-3 flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!title.trim()) return;
            addChecklistItem({
              title,
              phase,
              txType: c.type,
              side: c.side,
              required: req === "required",
              level: req,
              source: "brokerage",
              ...(when ? { when } : {}),
            });
            setTitle("");
          }}
        >
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            aria-label="New checklist step"
            placeholder="Step, e.g. Tell the office scheduler three days before the inspection"
            className="h-9 min-w-72 flex-1 rounded-full border border-border bg-surface px-3 text-sm outline-none focus:ring-2 focus:ring-ring/30"
          />
          <Select
            label="Phase"
            value={phase}
            onChange={setPhase}
            options={(["start", "contract", "pre_closing", "post_closing"] as Phase[]).map((p) => ({
              value: p,
              label: PHASE_LABEL[p],
            }))}
          />
          <Select
            label="Level"
            value={req}
            onChange={setReq}
            options={[
              { value: "required", label: "Required" },
              { value: "recommended", label: "Suggested" },
              { value: "optional", label: "Optional" },
            ]}
          />
          <Select label="Applies when" value={when} onChange={(v: ConditionKey | "") => setWhen(v)} options={MODIFIERS} />
          <Btn type="submit" disabled={!title.trim()}>
            <Plus className="size-4" /> Add step
          </Btn>
        </form>
      )}
      {own > 0 && (
        <p className="mt-2 text-xs text-muted-foreground">
          Agents have added {own} step{own === 1 ? "" : "s"} of their own on individual deals; those never change the office list.
        </p>
      )}
    </Card>
  );
}
