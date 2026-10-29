import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  Check,
  CircleDashed,
  Hand,
  ShieldCheck,
  Sparkles,
  UserCheck,
  UserPlus,
  X,
} from "lucide-react";
import { FoundationShell } from "@/components/foundation/FoundationShell";
import { BrokerOSTag, Btn, Card, Chip, EmptyState, PageHeader, PersonChip } from "@/components/kit";
import {
  activateRecruit,
  prepareSetup,
  reviewOnbItem,
  runSetup,
  withdrawRecruit,
} from "@/domain/actions";
import { dateTime, officeOf, personOf, shortDate } from "@/domain/format";
import {
  canActivate,
  GATE_LABEL,
  KIND_LABEL,
  SOURCE_LABEL,
  gates,
  itemsWithTemplate,
  loginAccepted,
  progress,
  setupComplete,
  stageOf,
} from "@/domain/onboarding";
import { brokerOSOn, can } from "@/domain/permissions";
import { useActor, useData, useSession } from "@/domain/store";
import type { OnbItem, OnbKind, OnbTemplateItem, Recruit } from "@/domain/types";
import {
  ClassChip,
  EvidenceNote,
  ItemChip,
  KIND_ICON,
  ProgressBar,
  StageChip,
} from "@/features/onboarding/parts";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/onboarding_/$recruitId")({
  head: () => ({ meta: [{ title: "Onboarding record | Broker OS" }] }),
  component: RecruitPage,
});

const KIND_ORDER: OnbKind[] = [
  "verification",
  "profile",
  "document",
  "signature",
  "policy",
  "training",
];

function RecruitPage() {
  const { recruitId } = Route.useParams();
  const data = useData();
  const actor = useActor();
  const { client } = useSession();
  const r = data.recruits.find((x) => x.id === recruitId);

  if (!brokerOSOn(data, client) || !can(actor, "onboarding.manage") || !r)
    return (
      <FoundationShell>
        <BackLink />
        <Card>
          <EmptyState
            title={r ? "Onboarding records are for office staff" : "Onboarding record not found"}
            body="Switch to a staff persona in the Demo panel."
          />
        </Card>
      </FoundationShell>
    );

  const stage = stageOf(r);
  const p = progress(r);
  const office = officeOf(data, r.officeId);
  const rows = itemsWithTemplate(r);

  return (
    <FoundationShell>
      <BackLink />
      <PageHeader
        eyebrow={`Onboarding · ${office?.name ?? ""}`}
        icon={UserPlus}
        title={r.name}
        subtitle={`${r.previousBrokerage ?? ""} · ${r.plan} · starts ${shortDate(r.startDate)}`}
        actions={
          <>
            <BrokerOSTag />
            <StageChip stage={stage} />
          </>
        }
      />
      <Card className="mb-4">
        <div className="flex flex-wrap items-center gap-4">
          <div className="min-w-[220px] flex-1">
            <p className="text-sm font-medium">
              {p.done} of {p.total} required items done
            </p>
            <ProgressBar pct={p.pct} className="mt-2" />
          </div>
          <PersonChip person={personOf(data, r.sponsorId)} sub="Sponsor" />
          {r.status === "withdrawn" && <Chip>Withdrawn: {r.withdrawnReason}</Chip>}
          {r.status === "active" && <Chip tone="ok">Active since {shortDate(r.activatedAt)}</Chip>}
        </div>
      </Card>

      <div className="grid gap-4 xl:grid-cols-[1fr_380px]">
        <Card title="Requirements" pad={false}>
          <ul className="divide-y divide-border">
            {[...rows]
              .sort((a, b) => KIND_ORDER.indexOf(a.tpl.kind) - KIND_ORDER.indexOf(b.tpl.kind))
              .map(({ item, tpl }) => (
                <RequirementRow key={tpl.id} r={r} item={item} tpl={tpl} />
              ))}
          </ul>
        </Card>

        <div className="space-y-4">
          <SetupPlan r={r} />
          <Card title="Permissions unlocked by training">
            <ul className="space-y-2 text-sm">
              {gates(r).map((g) => (
                <li key={g.gate} className="flex items-center justify-between gap-2">
                  <span>
                    {GATE_LABEL[g.gate]}
                    <span className="block text-xs text-muted-foreground">via {g.via}</span>
                  </span>
                  {g.open ? <Chip tone="ok">Unlocked</Chip> : <Chip tone="warn">Locked</Chip>}
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-muted-foreground">
              Enforced by the Broker OS rules engine: a locked agent is warned or blocked when they
              try the action, the same block-or-warn setting as document rules.
            </p>
          </Card>
          <Card title="Details">
            <dl className="grid grid-cols-[110px_1fr] gap-y-1.5 text-sm">
              <dt className="text-muted-foreground">Email</dt>
              <dd className="truncate">{r.email}</dd>
              <dt className="text-muted-foreground">License</dt>
              <dd>{r.license}</dd>
              <dt className="text-muted-foreground">Invited</dt>
              <dd>{shortDate(r.invitedAt)}</dd>
              <dt className="text-muted-foreground">Login</dt>
              <dd>{loginAccepted(r) ? "Invitation accepted" : "Not accepted yet"}</dd>
            </dl>
            {r.status === "open" && <Withdraw r={r} />}
          </Card>
          <Card title="Activity">
            <ol className="space-y-2 text-sm">
              {[...r.history].reverse().map((h, i) => (
                <li key={i}>
                  <p>{h.text}</p>
                  <p className="text-xs text-muted-foreground">
                    {h.by === "aspen" ? "Aspen" : (personOf(data, h.by)?.name ?? r.name)} ·{" "}
                    {dateTime(h.at)}
                  </p>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </div>

      <EvidenceNote>
        <p>
          <b className="text-foreground">Setup plan classes</b> come from the capability check in
          the intelligence layer (products/broker-os/agent-onboarding).{" "}
          <b className="text-foreground">Reuse</b> = exists today and is confirmed in code;{" "}
          <b className="text-foreground">Build new</b> = Broker OS work;{" "}
          <b className="text-foreground">Unknown</b> = no integration found, so staff do it by hand.
        </p>
        <p>
          <b className="text-foreground">Prepare → confirm → run:</b> Aspen proposes the plan;
          nothing touches another system until a person confirms. Matches the Broker OS guardrail
          “Aspen proposes and modules execute”.
        </p>
      </EvidenceNote>
    </FoundationShell>
  );
}

function BackLink() {
  return (
    <Link
      to="/onboarding"
      className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-primary"
    >
      <ArrowLeft className="size-4" /> Onboarding
    </Link>
  );
}

function RequirementRow({ r, item, tpl }: { r: Recruit; item: OnbItem; tpl: OnbTemplateItem }) {
  const data = useData();
  const [correcting, setCorrecting] = useState(false);
  const [note, setNote] = useState("");
  const Icon = KIND_ICON[tpl.kind];
  const open = r.status === "open";
  const staffToDo =
    tpl.owner === "staff" && (item.state === "not_started" || item.state === "submitted");
  const toReview = tpl.owner === "recruit" && item.state === "submitted";
  return (
    <li className="px-4 py-3">
      <div className="flex flex-wrap items-start gap-3">
        <Icon className="mt-0.5 size-4 shrink-0 text-primary" />
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2 font-medium">
            {tpl.title}
            {!tpl.required && <Chip>Recommended</Chip>}
          </p>
          <p className="text-xs text-muted-foreground">
            {KIND_LABEL[tpl.kind]} · {SOURCE_LABEL[tpl.source]} ·{" "}
            {tpl.owner === "staff" ? "Office staff" : "New agent"}
            {item.fileName ? ` · ${item.fileName}` : ""}
            {item.at
              ? ` · ${shortDate(item.at)}${item.by ? ` by ${personOf(data, item.by)?.name ?? r.name}` : ""}`
              : ""}
          </p>
          {item.note && (
            <p
              className={cn(
                "mt-1 rounded-lg px-2 py-1 text-sm",
                item.state === "needs_correction" ? "bg-urgent-soft text-urgent" : "bg-secondary",
              )}
            >
              {item.note}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <ItemChip state={item.state} />
          {open && staffToDo && (
            <Btn size="sm" onClick={() => reviewOnbItem(r.id, tpl.id, "approved")}>
              <ShieldCheck className="size-3.5" /> Mark verified
            </Btn>
          )}
          {open && toReview && (
            <>
              <Btn size="sm" onClick={() => reviewOnbItem(r.id, tpl.id, "approved")}>
                <Check className="size-3.5" /> Approve
              </Btn>
              <Btn size="sm" variant="danger" onClick={() => setCorrecting((v) => !v)}>
                <X className="size-3.5" /> Needs correction
              </Btn>
            </>
          )}
          {open && tpl.waivable && item.state !== "waived" && item.state !== "approved" && (
            <Btn
              size="sm"
              variant="ghost"
              onClick={() => reviewOnbItem(r.id, tpl.id, "waived", "Waived by staff")}
            >
              Waive
            </Btn>
          )}
        </div>
      </div>
      {correcting && (
        <div className="mt-2 flex gap-2 pl-7">
          <input
            autoFocus
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="What needs fixing? The new agent sees this."
            aria-label="Correction note"
            className="h-9 flex-1 rounded-full border border-border bg-surface px-3 text-sm"
          />
          <Btn
            size="sm"
            variant="danger"
            disabled={!note.trim()}
            onClick={() => {
              reviewOnbItem(r.id, tpl.id, "needs_correction", note);
              setCorrecting(false);
              setNote("");
            }}
          >
            Send back
          </Btn>
        </div>
      )}
    </li>
  );
}

function SetupPlan({ r }: { r: Recruit }) {
  const stage = stageOf(r);
  const ready = stage === "ready";
  const pending = r.setup.filter((s) => s.state === "pending").length;
  const [confirming, setConfirming] = useState(false);
  return (
    <Card
      title="Activation setup"
      action={
        r.setupPreparedAt && pending > 0 ? (
          <Chip tone="brand">
            <Sparkles className="size-3" /> Prepared by Aspen
          </Chip>
        ) : null
      }
    >
      <ol className="space-y-3">
        {r.setup.map((s) => (
          <li key={s.id} className="flex items-start gap-2.5">
            <span className="mt-0.5">
              {s.state === "done" ? (
                <Check className="size-4 text-ok" />
              ) : s.state === "manual" ? (
                <Hand className="size-4 text-warn" />
              ) : (
                <CircleDashed className="size-4 text-muted-foreground" />
              )}
            </span>
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-1.5 text-sm font-medium">
                {s.label}
                <ClassChip cls={s.cls} />
              </p>
              <p className="text-xs text-muted-foreground">
                {s.system} · {s.evidence}
                {s.state === "manual" ? " Done by hand." : ""}
              </p>
            </div>
          </li>
        ))}
      </ol>
      {r.status === "open" && (
        <div className="mt-4 space-y-2 border-t border-border pt-3">
          {!ready && pending > 0 && (
            <p className="text-xs text-muted-foreground">
              Setup can run once every required item is done.
            </p>
          )}
          {ready && pending > 0 && !r.setupPreparedAt && (
            <Btn onClick={() => prepareSetup(r.id)}>
              <Sparkles className="size-4" /> Ask Aspen to prepare setup
            </Btn>
          )}
          {ready && pending > 0 && r.setupPreparedAt && !confirming && (
            <Btn onClick={() => setConfirming(true)}>Review & run setup</Btn>
          )}
          {confirming && (
            <div className="rounded-xl border border-border bg-secondary/50 p-3 text-sm">
              <p>
                This creates {r.name}'s Lone Wolf user, licenses and roster entry, opens the
                resources library and sends a welcome notice. Back Office has no integration, so
                it's left for you to enter by hand.
              </p>
              <div className="mt-2 flex gap-2">
                <Btn
                  size="sm"
                  onClick={() => {
                    runSetup(r.id);
                    setConfirming(false);
                  }}
                >
                  Confirm & run {pending} steps
                </Btn>
                <Btn size="sm" variant="ghost" onClick={() => setConfirming(false)}>
                  Cancel
                </Btn>
              </div>
            </div>
          )}
          {setupComplete(r) && (
            <Btn disabled={!canActivate(r)} onClick={() => activateRecruit(r.id)}>
              <UserCheck className="size-4" /> Activate agent
            </Btn>
          )}
        </div>
      )}
    </Card>
  );
}

function Withdraw({ r }: { r: Recruit }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  return open ? (
    <div className="mt-3 flex gap-2">
      <input
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        placeholder="Reason"
        aria-label="Withdrawal reason"
        className="h-8 flex-1 rounded-full border border-border bg-surface px-3 text-sm"
      />
      <Btn
        size="sm"
        variant="danger"
        disabled={!reason.trim()}
        onClick={() => withdrawRecruit(r.id, reason.trim())}
      >
        Withdraw
      </Btn>
    </div>
  ) : (
    <div className="mt-3">
      <Btn size="sm" variant="ghost" onClick={() => setOpen(true)}>
        Withdraw onboarding
      </Btn>
    </div>
  );
}
