import { useMemo, useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowRight, FileSignature, Lock, Plus, UserPlus } from "lucide-react";
import { FoundationShell } from "@/components/foundation/FoundationShell";
import {
  BrokerOSTag,
  Btn,
  Card,
  Chip,
  EmptyState,
  PageHeader,
  PersonChip,
  Segmented,
  Select,
  Stat,
} from "@/components/kit";
import {
  acceptApplicant,
  addTemplateItem,
  completeOnbItem,
  declineApplicant,
  inviteRecruit,
  invitedWithoutOnboarding,
  retireTemplateItem,
} from "@/domain/actions";
import { AgentsTab } from "@/features/onboarding/Offboarding";
import { cn } from "@/lib/utils";
import { TraceTag } from "@/trace/TraceUI";
import { officeOf, personOf, shortDate } from "@/domain/format";
import {
  GATE_LABEL,
  JURISDICTION_LABEL,
  KIND_LABEL,
  isRetired,
  OFFICE_JURISDICTION,
  templateLibrary,
  SOURCE_LABEL,
  gates,
  itemsWithTemplate,
  progress,
  stageOf,
  templateFor,
  waitingOn,
  type RecruitStage,
} from "@/domain/onboarding";
import { brokerOSOn, can, canIn } from "@/domain/permissions";
import { useActor, useData, useSession } from "@/domain/store";
import type { Jurisdiction, OnbKind, OnbSource, OnbTemplateItem, Recruit } from "@/domain/types";
import {
  EvidenceNote,
  ItemChip,
  KIND_ICON,
  ProgressBar,
  StageChip,
} from "@/features/onboarding/parts";

export const Route = createFileRoute("/onboarding")({
  validateSearch: (s: Record<string, unknown>): { tab?: string } => (typeof s["tab"] === "string" ? { tab: s["tab"] } : {}),
  head: () => ({ meta: [{ title: "Onboarding | Broker OS" }] }),
  component: OnboardingPage,
});

function OnboardingPage() {
  const data = useData();
  const actor = useActor();
  const { client } = useSession();

  if (!brokerOSOn(data, client))
    return (
      <FoundationShell>
        <PageHeader eyebrow="Broker OS" icon={UserPlus} title="Onboarding" />
        <Card>
          <EmptyState title="Agent onboarding comes with Broker OS" />
        </Card>
      </FoundationShell>
    );

  const mine = data.recruits.find((r) => r.personId === actor.id && r.status !== "withdrawn");
  if (!can(actor, "onboarding.manage"))
    return mine ? (
      <MyOnboarding recruit={mine} />
    ) : (
      <FoundationShell>
        <PageHeader eyebrow="Broker OS" icon={UserPlus} title="Onboarding" />
        <Card>
          <EmptyState
            title="Onboarding is run by your office staff"
            body="New agents see their own checklist here after they accept the invitation."
          />
        </Card>
      </FoundationShell>
    );
  return <StaffOnboarding />;
}

// ---------- staff ----------
type Filter = "open" | RecruitStage;

function StaffOnboarding() {
  const data = useData();
  const actor = useActor();
  const search = Route.useSearch();
  const [tab, setTab] = useState<"pipeline" | "agents" | "template">((search.tab as "agents") ?? "pipeline");
  useEffect(() => { if (search.tab) setTab(search.tab as "agents"); }, [search.tab]);
  const [filter, setFilter] = useState<Filter>("open");
  const [inviting, setInviting] = useState(false);

  const withStage = data.recruits.map((r) => ({ r, stage: stageOf(r) }));
  const open = withStage.filter((x) => x.r.status === "open");
  const count = (s: RecruitStage) => withStage.filter((x) => x.stage === s).length;
  const waitingReview = open.reduce(
    (n, x) => n + x.r.items.filter((i) => i.state === "submitted").length,
    0,
  );
  const list = filter === "open" ? open : withStage.filter((x) => x.stage === filter);

  return (
    <FoundationShell>
      <PageHeader
        eyebrow="Broker OS"
        icon={UserPlus}
        title="Agent onboarding"
        subtitle="One checklist per new agent, built from state, brokerage and office requirements. Activation sets the agent up across Lone Wolf in one step."
        actions={
          <>
            <TraceTag id="onboarding-packet" />
            <BrokerOSTag />
            {can(actor, "onboarding.provision") && (
              <Btn onClick={() => setInviting((v) => !v)}>
                <Plus className="size-4" /> Invite agent
              </Btn>
            )}
          </>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="In onboarding" value={open.length} hint="Invited, not yet active" />
        <Stat
          label="Items waiting on review"
          value={waitingReview}
          tone={waitingReview ? "warn" : "default"}
          hint="Submitted by new agents"
        />
        <Stat
          label="Needs correction"
          value={count("needs_correction")}
          tone={count("needs_correction") ? "urgent" : "default"}
        />
        <Stat
          label="Ready to activate"
          value={count("ready")}
          tone={count("ready") ? "ok" : "default"}
          hint="All required items done"
        />
      </div>

      {inviting && <InviteForm onDone={() => setInviting(false)} />}
      <Applicants />

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: "pipeline", label: "Pipeline" },
            { value: "agents", label: "Agents & offboarding" },
            { value: "template", label: "Requirements template" },
          ]}
        />
      </div>

      {tab === "pipeline" ? (
        <>
          <div className="mb-3">
            <Segmented
              value={filter}
              onChange={setFilter}
              options={[
                { value: "open", label: "All open", count: open.length },
                {
                  value: "needs_correction",
                  label: "Needs correction",
                  count: count("needs_correction"),
                },
                { value: "in_review", label: "Waiting on review", count: count("in_review") },
                { value: "ready", label: "Ready", count: count("ready") },
                { value: "invited", label: "Invited", count: count("invited") },
                { value: "active", label: "Active", count: count("active") },
                { value: "withdrawn", label: "Withdrawn", count: count("withdrawn") },
              ]}
            />
          </div>
          <Card pad={false}>
            {list.length === 0 ? (
              <EmptyState title="Nobody here" body="Try another filter." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="text-left text-xs text-muted-foreground">
                    <tr className="border-b border-border">
                      <th className="px-4 py-2 font-medium">New agent</th>
                      <th className="px-4 py-2 font-medium">Office</th>
                      <th className="px-4 py-2 font-medium">Stage</th>
                      <th className="px-4 py-2 font-medium">Required items</th>
                      <th className="px-4 py-2 font-medium">Waiting on</th>
                      <th className="px-4 py-2 font-medium">Sponsor</th>
                      <th className="px-4 py-2 font-medium">Start</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {list.map(({ r, stage }) => (
                      <PipelineRow key={r.id} r={r} stage={stage} />
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      ) : tab === "agents" ? (
        <AgentsTab />
      ) : (
        <TemplateView />
      )}

      <EvidenceNote>
        <p>
          <b className="text-foreground">Customer:</b> a ~100-agent BC brokerage (Oct 29 call)
          onboards 2–3 agents a month by hand from a TransactionDesk “personnel” template plus a
          Google Drive link, and wants one action that does the rest (BC p27, p46).
        </p>
        <p>
          <b className="text-foreground">Since then, Gong:</b> BrokerSumo sends the packet and
          creates the profile on signature, and Lone Wolf doesn't (Luxe @43:01, Lasco @29:55); an
          onboarding director wants agents held until forms are done (W&P @43:03); card on file is
          part of onboarding (Intero @21:56). 9 competitors claim onboarding; it shows up in 24 lost
          deals.
        </p>
        <p>
          <b className="text-foreground">Roadmap:</b> Agent Onboarding Workflow (row 81, MVP) vs
          Wave 3 in the implementation plan: still unresolved.
        </p>
      </EvidenceNote>
    </FoundationShell>
  );
}

/** Applicants who signed the brokerage's public Authentisign sign-link. Staff accept before any invite. */
function Applicants() {
  const data = useData();
  const actor = useActor();
  const navigate = useNavigate();
  const fresh = data.applicants.filter((a) => a.status === "new");
  if (fresh.length === 0) return null;
  return (
    <Card
      className="mb-4"
      title={
        <span className="flex items-center gap-2">
          <FileSignature className="size-4 text-primary" /> New applications from your website
        </span>
      }
      action={
        <>
          <TraceTag id="signlink-intake" />
          <Chip tone="muted">Authentisign sign-link</Chip>
        </>
      }
      pad={false}
    >
      <ul className="divide-y divide-border">
        {fresh.map((a) => {
          const mayAct = canIn(actor, "onboarding.provision", a.officeId);
          return (
            <li key={a.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{a.name}</p>
                <p className="text-xs text-muted-foreground">
                  {a.email} · {officeOf(data, a.officeId)?.name} · signed {shortDate(a.signedAt)}
                </p>
                <p className="text-xs text-muted-foreground">{a.form}</p>
                {a.prequal && (
                  <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                    <Chip tone="info">Pre-qualification</Chip>
                    {a.prequal.yearsLicensed} yrs licensed · {a.prequal.lastYearDeals} deals last
                    year · from {a.prequal.coming_from} · wants {a.prequal.expects}
                    <TraceTag id="prequal" />
                  </p>
                )}
              </div>
              {mayAct ? (
                <>
                  <Btn size="sm" variant="ghost" onClick={() => declineApplicant(a.id)}>
                    Decline
                  </Btn>
                  <Btn
                    size="sm"
                    onClick={() => {
                      const id = acceptApplicant(a.id, "80/20 split");
                      if (id)
                        void navigate({ to: "/onboarding/$recruitId", params: { recruitId: id } });
                    }}
                  >
                    Accept & invite
                  </Btn>
                </>
              ) : (
                <span className="text-xs text-muted-foreground">
                  {officeOf(data, a.officeId)?.name} office manager decides
                </span>
              )}
            </li>
          );
        })}
      </ul>
      <p className="border-t border-border px-4 py-2 text-[11px] text-muted-foreground">
        The public link collects name, email and a signed application only. Tax and banking forms
        come after the invitation. Hearing about a signed link needs a new Authentisign event (not
        built).
      </p>
    </Card>
  );
}

function PipelineRow({ r, stage }: { r: Recruit; stage: RecruitStage }) {
  const data = useData();
  const p = progress(r);
  const who = waitingOn(r);
  return (
    <tr className="border-b border-border last:border-0 hover:bg-secondary/40">
      <td className="px-4 py-3">
        <Link
          to="/onboarding/$recruitId"
          params={{ recruitId: r.id }}
          className="font-medium text-foreground hover:text-primary hover:underline"
        >
          {r.name}
        </Link>
        <p className="text-xs text-muted-foreground">{r.previousBrokerage ?? r.email}</p>
      </td>
      <td className="px-4 py-3 text-muted-foreground">{officeOf(data, r.officeId)?.name}</td>
      <td className="px-4 py-3">
        <StageChip stage={stage} />
      </td>
      <td className="px-4 py-3">
        <div className="flex items-center gap-2">
          <ProgressBar pct={p.pct} className="w-24" />
          <span className="text-xs tabular-nums text-muted-foreground">
            {p.done}/{p.total}
          </span>
        </div>
      </td>
      <td className="px-4 py-3">
        {who === "staff" ? (
          <Chip tone="warn">Office staff</Chip>
        ) : who === "recruit" ? (
          <Chip>New agent</Chip>
        ) : (
          <span className="text-xs text-muted-foreground">—</span>
        )}
      </td>
      <td className="px-4 py-3">
        <PersonChip person={personOf(data, r.sponsorId)} />
      </td>
      <td className="px-4 py-3 text-muted-foreground">{shortDate(r.startDate)}</td>
      <td className="px-4 py-3 text-right">
        <Link
          to="/onboarding/$recruitId"
          params={{ recruitId: r.id }}
          aria-label={`Open ${r.name}`}
          className="text-muted-foreground hover:text-primary"
        >
          <ArrowRight className="size-4" />
        </Link>
      </td>
    </tr>
  );
}

function InviteForm({ onDone }: { onDone: () => void }) {
  const data = useData();
  const actor = useActor();
  const navigate = useNavigate();
  const offices = data.offices.filter((o) => canIn(actor, "onboarding.provision", o.id));
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [officeId, setOfficeId] = useState(offices[0]?.id ?? "aus");
  const [plan, setPlan] = useState("80/20 split");
  const [start, setStart] = useState("2026-11-16");
  // Run 9 (C): start from an invitation already sent on the People page, so the details are entered once.
  const invited = invitedWithoutOnboarding(data).filter((u) => offices.some((o) => o.id === u.officeIds[0]));
  const [fromId, setFromId] = useState("");
  const from = invited.find((u) => u.id === fromId);
  const shownOffice = from ? from.officeIds[0]! : officeId;
  const items = templateFor(shownOffice);
  const by = (s: OnbSource) => items.filter((i) => i.source === s).length;
  const duplicate = !from && data.recruits.some((r) => r.email.toLowerCase() === email.trim().toLowerCase());
  const past = start < data.now.slice(0, 10);
  const valid = (from || (name.trim() && /\S+@\S+\.\S+/.test(email))) && !duplicate && !past;
  return (
    <Card className="mb-4" title="Invite a new agent">
      {invited.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-2 text-sm" data-testid="from-invitation">
          <Select
            label="From an invitation already sent"
            value={fromId}
            onChange={setFromId}
            options={[
              { value: "", label: "No: enter the details here" },
              ...invited.map((u) => ({ value: u.id, label: `${u.firstName} ${u.lastName} (${u.email})` })),
            ]}
          />
          {from && <span className="text-muted-foreground">Name, email and office come from the invitation. Nothing to enter again.</span>}
        </div>
      )}
      <div className="grid gap-3 md:grid-cols-2">
        <input
          value={from ? `${from.firstName} ${from.lastName}` : name}
          disabled={Boolean(from)}
          onChange={(e) => setName(e.target.value)}
          placeholder="Full name"
          aria-label="Full name"
          className="h-9 rounded-full border border-border bg-surface px-3 text-sm disabled:opacity-70"
        />
        <input
          value={from ? (from.email ?? "") : email}
          disabled={Boolean(from)}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Email"
          aria-label="Email"
          className="h-9 rounded-full border border-border bg-surface px-3 text-sm disabled:opacity-70"
        />
        <div className="flex flex-wrap items-center gap-2">
          {from ? (
            <span className="text-sm">Office: <b>{offices.find((o) => o.id === shownOffice)?.name ?? shownOffice}</b></span>
          ) : (
            <Select
              label="Office"
              value={officeId}
              onChange={setOfficeId}
              options={offices.map((o) => ({ value: o.id, label: o.name }))}
            />
          )}
          <Select
            label="Commission plan"
            value={plan}
            onChange={setPlan}
            options={["70/30 split", "80/20 split", "90/10 cap", "100% + fee"].map((p) => ({
              value: p,
              label: p,
            }))}
          />
          <label className="flex items-center gap-2 text-sm text-muted-foreground">
            Start
            <input
              type="date"
              min={data.now.slice(0, 10)}
              value={start}
              onChange={(e) => setStart(e.target.value)}
              className="h-9 rounded-full border border-border bg-surface px-3 text-sm text-foreground"
            />
          </label>
        </div>
        <p className="self-center text-sm text-muted-foreground">
          {items.length} requirements: {by("state")}{" "}
          {JURISDICTION_LABEL[OFFICE_JURISDICTION[shownOffice] ?? "TX"]}, {by("brokerage")} Summit
          {by("office") ? `, ${by("office")} office-only` : ""}. The invitation goes through Lone
          Wolf sign-in (Authentication API).
        </p>
      </div>
      {(duplicate || past) && (
        <p className="mt-2 text-sm text-urgent">
          {duplicate ? "Someone with this email is already in onboarding. " : ""}
          {past ? "The start date is in the past." : ""}
        </p>
      )}
      <div className="mt-3 flex justify-end gap-2">
        <Btn variant="ghost" onClick={onDone}>
          Cancel
        </Btn>
        <Btn
          disabled={!valid}
          onClick={() => {
            const startDate = new Date(`${start}T09:00:00`).toISOString();
            const id = from
              ? inviteRecruit({ fromUserId: from.id, plan, startDate })
              : inviteRecruit({ name: name.trim(), email: email.trim(), officeId, plan, startDate });
            onDone();
            if (id) void navigate({ to: "/onboarding/$recruitId", params: { recruitId: id } });
          }}
        >
          {from ? "Start onboarding" : "Send invitation"}
        </Btn>
      </div>
    </Card>
  );
}

function TemplateView() {
  const data = useData();
  const actor = useActor();
  const [j, setJ] = useState<Jurisdiction>("TX");
  const [officeId, setOfficeId] = useState<string>("all");
  const [adding, setAdding] = useState(false);
  const rows = templateLibrary(j).filter(
    (i) => officeId === "all" || !i.officeId || i.officeId === officeId,
  );
  const inFlight = data.recruits.filter((r) => r.status === "open").length;
  const groups: { source: OnbSource; title: string; note: string }[] = [
    {
      source: "state",
      title: "State defaults",
      note: "Locked. A Lone Wolf-provided starting point; who maintains it per state is still open.",
    },
    {
      source: "brokerage",
      title: "Brokerage additions",
      note: "Summit's own requirements, every office.",
    },
    { source: "office", title: "Office additions", note: "Apply to one office only." },
  ];
  const usedBy = (jur: Jurisdiction) =>
    data.offices.filter((o) => OFFICE_JURISDICTION[o.id] === jur).map((o) => o.name);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Segmented
          value={j}
          onChange={setJ}
          options={(["TX", "BC"] as Jurisdiction[]).map((x) => ({
            value: x,
            label: JURISDICTION_LABEL[x],
          }))}
        />
        {j === "TX" && (
          <Select
            label="Office"
            value={officeId}
            onChange={setOfficeId}
            options={[
              { value: "all", label: "All offices" },
              ...data.offices.map((o) => ({ value: o.id, label: o.name })),
            ]}
          />
        )}
        {j === "TX" && can(actor, "onboarding.provision") && (
          <Btn size="sm" onClick={() => setAdding((v) => !v)}>
            <Plus className="size-3.5" /> Add requirement
          </Btn>
        )}
        <TraceTag id="onb-template" />
        <span className="text-sm text-muted-foreground">
          {usedBy(j).length
            ? `Used by ${usedBy(j).join(", ")}`
            : "Not used by any Summit office. Shown to prove requirements are set per jurisdiction."}
        </span>
      </div>
      {adding && <AddRequirement onDone={() => setAdding(false)} />}
      <p className="text-xs text-muted-foreground">
        Changes apply to new invitations. The {inFlight} people already in onboarding keep the
        checklist they were invited with.
      </p>
      {groups.map((g) => {
        const items = rows.filter((r) => r.source === g.source);
        if (!items.length) return null;
        return (
          <Card
            key={g.source}
            title={g.title}
            action={<span className="text-xs text-muted-foreground">{g.note}</span>}
            pad={false}
          >
            <ul className="divide-y divide-border">
              {items.map((i) => (
                <TemplateRow key={i.id} item={i} officeName={officeOf(data, i.officeId)?.name} />
              ))}
            </ul>
          </Card>
        );
      })}
    </div>
  );
}

function TemplateRow({
  item,
  officeName,
}: {
  item: OnbTemplateItem;
  officeName?: string | undefined;
}) {
  const actor = useActor();
  const Icon = KIND_ICON[item.kind];
  const retired = isRetired(item.id);
  const editable =
    item.source !== "state" &&
    canIn(actor, "onboarding.provision", item.officeId ?? actor.officeId) &&
    (Boolean(item.officeId) || actor.role === "broker");
  return (
    <li className={cn("flex flex-wrap items-start gap-3 px-4 py-3", retired && "opacity-50")}>
      <Icon className="mt-0.5 size-4 shrink-0 text-primary" />
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-2 font-medium">
          {item.title}
          {item.source === "state" && <Lock className="size-3 text-muted-foreground" />}
          {officeName && <Chip>{officeName}</Chip>}
        </p>
        <p className="text-sm text-muted-foreground">{item.detail}</p>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <Chip tone="info">{KIND_LABEL[item.kind]}</Chip>
        <Chip>{item.owner === "staff" ? "Office staff" : "New agent"}</Chip>
        <Chip tone={item.required ? "warn" : "muted"}>
          {item.required ? "Required" : "Recommended"}
        </Chip>
        {item.gate && <Chip tone="brand">Unlocks: {GATE_LABEL[item.gate]}</Chip>}
        {item.sensitive && (
          <Chip tone="urgent">{item.sensitive === "tax" ? "Tax" : "Pay"}: managers only</Chip>
        )}
        {retired && <Chip>Retired</Chip>}
        {editable && (
          <Btn size="sm" variant="ghost" onClick={() => retireTemplateItem(item.id, !retired)}>
            {retired ? "Restore" : "Retire"}
          </Btn>
        )}
      </div>
    </li>
  );
}

function AddRequirement({ onDone }: { onDone: () => void }) {
  const data = useData();
  const actor = useActor();
  const [title, setTitle] = useState("");
  const [detail, setDetail] = useState("");
  const [kind, setKind] = useState<OnbKind>("document");
  const [scope, setScope] = useState(actor.role === "broker" ? "brokerage" : actor.officeId);
  const [required, setRequired] = useState("required");
  const [owner, setOwner] = useState<"recruit" | "staff">("recruit");
  const offices = data.offices.filter((o) => canIn(actor, "onboarding.provision", o.id));
  const field = "h-9 rounded-full border border-border bg-surface px-3 text-sm";
  return (
    <Card title="Add a requirement">
      <div className="grid gap-3 md:grid-cols-2">
        <input
          className={field}
          placeholder="Title"
          aria-label="Requirement title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <input
          className={field}
          placeholder="What the agent or staff need to do"
          aria-label="Requirement detail"
          value={detail}
          onChange={(e) => setDetail(e.target.value)}
        />
        <div className="flex flex-wrap items-center gap-2 md:col-span-2">
          <Select
            label="Type"
            value={kind}
            onChange={setKind}
            options={(Object.keys(KIND_LABEL) as OnbKind[]).map((k) => ({
              value: k,
              label: KIND_LABEL[k],
            }))}
          />
          <Select
            label="Applies to"
            value={scope}
            onChange={setScope}
            options={[
              ...(actor.role === "broker" ? [{ value: "brokerage", label: "Every office" }] : []),
              ...offices.map((o) => ({ value: o.id, label: `${o.name} only` })),
            ]}
          />
          <Select
            label="Done by"
            value={owner}
            onChange={setOwner}
            options={[
              { value: "recruit", label: "New agent" },
              { value: "staff", label: "Office staff" },
            ]}
          />
          <Select
            label="Level"
            value={required}
            onChange={setRequired}
            options={[
              { value: "required", label: "Required to activate" },
              { value: "recommended", label: "Recommended" },
            ]}
          />
          <div className="ml-auto flex gap-2">
            <Btn variant="ghost" onClick={onDone}>
              Cancel
            </Btn>
            <Btn
              disabled={!title.trim()}
              onClick={() => {
                addTemplateItem({
                  title: title.trim(),
                  detail: detail.trim() || title.trim(),
                  kind,
                  source: scope === "brokerage" ? "brokerage" : "office",
                  ...(scope === "brokerage" ? {} : { officeId: scope }),
                  required: required === "required",
                  waivable: true,
                  owner,
                });
                onDone();
              }}
            >
              Add to template
            </Btn>
          </div>
        </div>
      </div>
    </Card>
  );
}

// ---------- new agent ----------
const ACTION_LABEL: Record<OnbKind, string> = {
  profile: "Complete profile",
  document: "Upload",
  signature: "Sign in Authentisign",
  verification: "Submit",
  training: "Mark course complete",
  policy: "Read & acknowledge",
};

function MyOnboarding({ recruit }: { recruit: Recruit }) {
  const data = useData();
  const all = itemsWithTemplate(recruit);
  const mineToDo = all.filter((x) => x.tpl.owner === "recruit");
  const staff = all.filter((x) => x.tpl.owner === "staff");
  const p = progress(recruit);
  const stage = stageOf(recruit);
  const sponsor = personOf(data, recruit.sponsorId);
  const order = useMemo(
    () => ({ needs_correction: 0, not_started: 1, submitted: 2, approved: 3, waived: 4 }) as const,
    [],
  );
  const sorted = [...mineToDo].sort((a, b) => order[a.item.state] - order[b.item.state]);
  return (
    <FoundationShell>
      <PageHeader
        eyebrow="Broker OS"
        icon={UserPlus}
        title={stage === "active" ? "Your training record" : "Welcome to Summit Realty Group"}
        subtitle={
          stage === "active"
            ? `Active since ${shortDate(recruit.activatedAt)}. Training you finish here unlocks what you can submit in Transact.`
            : `Your onboarding checklist for ${officeOf(data, recruit.officeId)?.name}. Start date ${shortDate(recruit.startDate)}.`
        }
        actions={
          <>
            <TraceTag id="training-gates" />
            <StageChip stage={stage} />
          </>
        }
      />
      <Card className="mb-4">
        <div className="flex flex-wrap items-center gap-4">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">
              {p.done} of {p.total} required items done
            </p>
            <ProgressBar pct={p.pct} className="mt-2" />
          </div>
          <div className="text-sm text-muted-foreground">
            Questions? <PersonChip person={sponsor} sub="Your onboarding contact" />
          </div>
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <Card title="Your checklist" pad={false}>
          <ul className="divide-y divide-border">
            {sorted.map(({ item, tpl }) => {
              const Icon = KIND_ICON[tpl.kind];
              const actionable = item.state === "not_started" || item.state === "needs_correction";
              return (
                <li key={tpl.id} className="flex flex-wrap items-start gap-3 px-4 py-3">
                  <Icon className="mt-0.5 size-4 shrink-0 text-primary" />
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 font-medium">
                      {tpl.title}
                      {!tpl.required && <Chip>Recommended</Chip>}
                    </p>
                    <p className="text-sm text-muted-foreground">{tpl.detail}</p>
                    {item.state === "needs_correction" && item.note && (
                      <p className="mt-1 rounded-lg bg-urgent-soft px-2 py-1 text-sm text-urgent">
                        {item.note}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <ItemChip state={item.state} />
                    {actionable && (
                      <Btn size="sm" onClick={() => completeOnbItem(recruit.id, tpl.id)}>
                        {item.state === "needs_correction"
                          ? "Fix & resubmit"
                          : ACTION_LABEL[tpl.kind]}
                      </Btn>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
        <div className="space-y-4">
          <Card title="Your office is handling">
            <ul className="space-y-2 text-sm">
              {staff.map(({ item, tpl }) => (
                <li key={tpl.id} className="flex items-center justify-between gap-2">
                  <span>{tpl.title}</span>
                  <ItemChip state={item.state} />
                </li>
              ))}
            </ul>
          </Card>
          <Card title="What finishing unlocks">
            <ul className="space-y-2 text-sm">
              {gates(recruit).map((g) => (
                <li key={g.gate} className="flex items-center justify-between gap-2">
                  <span>{GATE_LABEL[g.gate]}</span>
                  {g.open ? <Chip tone="ok">Unlocked</Chip> : <Chip tone="warn">Locked</Chip>}
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-muted-foreground">
              Each is opened by a training item on your checklist. You report a course done and your
              office verifies it. Locked items block publishing a listing or submitting a file that
              needs them.
            </p>
          </Card>
        </div>
      </div>
    </FoundationShell>
  );
}
