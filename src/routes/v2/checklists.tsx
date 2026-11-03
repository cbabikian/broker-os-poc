import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ListChecks, Lock, Plus, Trash2 } from "lucide-react";
import { FoundationShell } from "@/v2/components/foundation/FoundationShell";
import {
  BrokerOSTag,
  Btn,
  Card,
  Chip,
  EmptyState,
  PageHeader,
  Segmented,
  Select,
} from "@/v2/components/kit";
import { addBrokerageRule, removeBrokerageRule } from "@/v2/domain/actions";
import { SIDE_LABEL } from "@/v2/domain/format";
import { brokerOSOn, can } from "@/v2/domain/permissions";
import { allRules, PHASE_LABEL } from "@/v2/domain/requirements";
import { useActor, useData, useSession } from "@/v2/domain/store";
import type { Phase, RuleItem, Side, TxType } from "@/v2/domain/types";

export const Route = createFileRoute("/v2/checklists")({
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

  const rules = allRules(data).filter((r) => r.txType === c.type && r.side === c.side);
  const phases = Array.from(new Set(rules.map((r) => r.phase)));
  const stateCount = rules.filter((r) => r.source === "state").length;
  const added = rules.filter((r) => r.source === "brokerage").length;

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
            <Btn onClick={() => setAdding((v) => !v)}>
              <Plus className="size-4" /> Add requirement
            </Btn>
          </>
        }
      />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Segmented
          value={combo}
          onChange={setCombo}
          options={COMBOS.map((x) => ({ value: x.value, label: x.label }))}
        />
        <span className="text-sm text-muted-foreground">
          {stateCount} Texas defaults · {added} Summit additions
        </span>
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
        of Workspace's unlabelled Flags column — confirm with Aaron.
      </p>
    </FoundationShell>
  );
}

function RuleRow({ r }: { r: RuleItem }) {
  return (
    <li className="flex flex-wrap items-center gap-2 px-4 py-2.5 text-sm">
      {r.source === "state" ? (
        <Lock className="size-3.5 text-muted-foreground" />
      ) : (
        <span className="size-3.5 rounded-full bg-brand" />
      )}
      <span className="min-w-0 flex-1">{r.title}</span>
      {r.when && <Chip tone="info">if {r.when.replace(/([A-Z])/g, " $1").toLowerCase()}</Chip>}
      {r.exemptible && <Chip tone="warn">Exemptible</Chip>}
      <Chip tone={r.level === "required" ? "urgent" : "muted"}>
        {r.level === "required" ? "Required" : "Recommended"}
      </Chip>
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
            onClick={() => removeBrokerageRule(r.id)}
            className="text-muted-foreground hover:text-urgent"
          >
            <Trash2 className="size-4" />
          </button>
        </span>
      )}
    </li>
  );
}

function AddRule({ type, side, onDone }: { type: TxType; side: Side; onDone: () => void }) {
  const [title, setTitle] = useState("");
  const [phase, setPhase] = useState<Phase>("contract");
  const [level, setLevel] = useState<"required" | "recommended">("required");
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
            { value: "recommended", label: "Recommended" },
          ]}
        />
        <Btn type="submit">Add</Btn>
      </form>
      <p className="mt-2 text-xs text-muted-foreground">
        Applies to every matching deal immediately, across all offices.
      </p>
    </Card>
  );
}
