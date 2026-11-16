import { TraceTag } from "@/trace/TraceUI";
import { useState, type ReactNode } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  FileSearch,
  AlertTriangle,
  ArrowRight,
  ClipboardCheck,
  Sparkles,
} from "lucide-react";
import { FoundationShell } from "@/components/foundation/FoundationShell";
import {
  BrokerOSTag,
  Card,
  Chip,
  DealLink,
  EmptyState,
  FundingChip,
  LaneChip,
  PersonChip,
  Stat,
} from "@/components/kit";
import { ackNotice, nextStage } from "@/domain/actions";
import { daysFrom, officeOf, personOf, relDay, shortDate, STAGE_LABEL } from "@/domain/format";
import { brokerOSOn, can, ROLE_LABEL, visibleTransactions, strictFor } from "@/domain/permissions";
import { aiOn } from "@/domain/aiVisibility";
import { aiSummaryFor } from "@/domain/ai4c";
import { nextAction } from "@/domain/lab";
import { audienceOf } from "@/domain/queue";
import { computeRequirements, PHASE_LABEL, requirementSummary } from "@/domain/requirements";
import { useActor, useData, useSession } from "@/domain/store";
import type { AppData } from "@/domain/types";
import { cn } from "@/lib/utils";
import { usePolished } from "@/lib/polish";
import { SponsoredSlot } from "@/features/home/SponsoredSlot";
import { CommunitySnippet } from "@/features/home/CommunitySnippet";
import { StartFlagsCard } from "@/features/story/HomeCards";
import { CapRailCard, GetStarted, NoticesRailCard, ProductionRailCard, QuickLinksCard, UpcomingCard } from "@/features/home/HomeRail";

export const Route = createFileRoute("/")({
  head: () => ({ meta: [{ title: "Home | Foundation" }] }),
  component: Home,
});

/**
 * Home, reorganised (Dan, 2026-11-16). Main column: what needs me, then my work. Right rail: quick links first, then
 * the things to glance at (cap, production, coming up, brokerage notices, getting started). One "Needs you" card
 * replaces three (attention, next on your deals, what the AI has), and nothing is listed twice.
 */
function Home() {
  const data = useData();
  const actor = useActor();
  const { client } = useSession();
  const strict = brokerOSOn(data, client);
  const hour = new Date(data.now).getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const brokerage = client !== "personal";
  const staffView = brokerage && actor.role !== "agent";

  const rail = (
    <>
      {brokerage && strict && <CapRailCard />}
      {brokerage && actor.role === "agent" && <ProductionRailCard />}
      <UpcomingCard />
      {brokerage && strict && <NoticesRailCard />}
      {brokerage && strict && <GetStarted place="rail" />}
      {brokerage && strict && <CommunitySnippet />}
    </>
  );

  return (
    <FoundationShell aspen="column" aspenTop={brokerage && strict ? <QuickLinksCard /> : undefined} aspenExtras={rail}>
      <div className="mb-5">
        <h1 className="text-[28px] font-semibold tracking-tight">
          {greeting}, {actor.name.split(" ")[0]}
        </h1>
        <p className="text-sm text-muted-foreground">
          {new Date(data.now).toLocaleDateString("en-US", {
            weekday: "long",
            month: "long",
            day: "numeric",
          })}{" "}
          · {ROLE_LABEL[actor.role]} ·{" "}
          {brokerage
            ? `Summit Realty Group · ${officeOf(data, actor.officeId)?.name}`
            : "Personal"}
        </p>
      </div>
      {/* A day-one brokerage's setup is the work, so it leads the page; otherwise it sits in the rail. */}
      {brokerage && strict && <GetStarted place="main" />}

      <div className="space-y-4">
        <NeedsYou />
        {brokerage && strict && <StartFlagsCard />}
        {brokerage && strict && <SponsoredSlot />}
        {!staffView && <AgentHome />}
        {staffView && actor.role === "reviewer" && <ReviewerHome strict={strict} />}
        {staffView &&
          (actor.role === "office_manager" || actor.role === "broker" || actor.role === "tc") && (
            <LeaderHome strict={strict} />
          )}
      </div>
      <SecondPassBanner />
    </FoundationShell>
  );
}

/** Prototype-only: what changed since the first pass, for reviewers flipping between them. */
function SecondPassBanner() {
  const { trace } = useSession();
  return (
    <p data-proto className="mt-6 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-muted-foreground">
      <FileSearch className="size-4" />
      <span>
        Prototype: every feature here is traced to its evidence
        {trace ? " (evidence tags are on)" : "; the flask in the top bar turns the tags on"}.
      </span>
      <Link
        to="/trace"
        search={{ tab: "learning" }}
        className="font-semibold text-primary hover:underline"
      >
        How it learned
      </Link>
    </p>
  );
}

// ---------------- Needs you (every role) ----------------
const NEXT_TONE = { correct: "urgent", wait: "muted", document: "warn", step: "info", answer: "info", submit: "ok" } as const;
const NEXT_LABEL = { correct: "Fix", wait: "Waiting", document: "Upload", step: "Step", answer: "Detail", submit: "Submit" } as const;
const AI_KIND: Record<string, string> = { E: "First look", F: "Amendment", G: "Answers", H: "Payouts" };

/**
 * One ranked list of what needs this person: corrections, documents required now, notices to acknowledge, the next
 * step on each remaining deal (lab 4a-exploratory H3, a hypothesis), and what the AI has waiting (4c I). A deal that
 * already has a correction or a required document on the list does not get a second "next step" row.
 */
function NeedsYou() {
  const data = useData();
  const actor = useActor();
  const { client } = useSession();
  const [all, setAll] = useState(false);
  const polished = usePolished();
  const strict = brokerOSOn(data, client);
  const isAgent = actor.role === "agent" || client === "personal";
  const deals = isAgent ? visibleTransactions(data, actor, client).filter((t) => t.status !== "closed") : [];
  const corrections = isAgent ? data.tasks.filter((t) => t.assigneeId === actor.id && !t.done && t.source === "review") : [];
  const missing = deals
    // Per deal: the brokerage's rules never apply to a deal the person's own client owns (phase 5, critic X11).
    .map((t) => ({ t, s: requirementSummary(computeRequirements(t, data, strictFor(data, client, t))) }))
    .filter((x) => x.s.requiredNow > 0 && strictFor(data, client, x.t));
  const acks = strict
    ? data.notices.filter((n) => n.requireAck && !n.acks[actor.id] && audienceOf(data, n).some((p) => p.id === actor.id))
    : [];
  const listed = new Set<string>([...corrections.map((c) => c.txId ?? ""), ...missing.map((m) => m.t.id)]);
  const next = strict && actor.role === "agent"
    ? data.transactions
        .filter((t) => t.agentId === actor.id && t.status === "active" && !t.filedAt && !listed.has(t.id))
        .sort((a, b) => (a.closingDate ?? "9").localeCompare(b.closingDate ?? "9"))
        .map((tx) => ({ tx, next: nextAction(tx, data, strictFor(data, client, tx)) }))
        .filter((x) => x.next && x.next.kind !== "wait")
    : [];
  const ai = strict && aiOn(data)
    ? aiSummaryFor(data, actor, visibleTransactions(data, actor, client), (tx) => strictFor(data, client, tx))
    : [];
  const total = corrections.length + missing.length + acks.length + next.length + ai.length;
  // Staff homes lead with their own queues; the card only appears for them when something is waiting.
  if (!isAgent && total === 0) return null;
  const LIMIT = 6;
  let shown = 0;
  const take = () => all || shown++ < LIMIT;

  return (
    <Card
      title={
        <span className="flex items-center gap-2">
          <AlertTriangle className={cn("size-4", corrections.length + missing.length ? "text-urgent" : "text-primary")} /> Needs you
          {total > 0 && <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] font-semibold tabular-nums text-muted-foreground">{total}</span>}
        </span>
      }
      action={<span className="flex items-center gap-2">{next.length > 0 && <Chip tone="brand">Hypothesis</Chip>}<TraceTag id="next-action" />{ai.length > 0 && <TraceTag id="ai-discoverability" />}</span>}
      className={corrections.length + missing.length + acks.length ? "priority-card" : ""}
    >
      {total === 0 ? (
        <p className="text-sm text-muted-foreground">You're clear. Nothing needs you right now.</p>
      ) : (
        <ul className="space-y-2.5" data-testid="needs-you">
          {corrections.filter(take).map((c) => {
            const tx = data.transactions.find((t) => t.id === c.txId);
            return (
              <Row key={c.id} tone="urgent" label="Correction" right={relDay(data.now, c.due)}>
                <span className="font-medium">{c.title}</span>
                {tx && (<>{" · "}<DealLink tx={tx} tab="documents" className="text-sm font-normal" /></>)}
                {c.detail && <p className="text-xs text-muted-foreground">{c.detail}</p>}
              </Row>
            );
          })}
          {missing.filter(take).map(({ t, s }) => (
            <Row key={t.id} tone="warn" label="Required now" right={t.closingDate ? `Closing ${relDay(data.now, t.closingDate).toLowerCase()}` : ""}>
              <DealLink tx={t} tab="documents" /> · {s.requiredNow} document{s.requiredNow === 1 ? "" : "s"} needed before you can submit
            </Row>
          ))}
          {acks.filter(take).map((n) => (
            <Row key={n.id} tone="brand" label="Notice"
              right={<button className="text-xs font-semibold text-primary hover:underline" onClick={() => ackNotice(n.id)}>Acknowledge</button>}>
              <span className="font-medium">{n.title}</span>
              <p className="line-clamp-1 text-xs text-muted-foreground">{n.body}</p>
            </Row>
          ))}
          {next.filter(take).map(({ tx, next: nx }) => (
            <Row key={tx.id} tone={NEXT_TONE[nx!.kind]} label={NEXT_LABEL[nx!.kind]} right={tx.closingDate ? `Closing ${relDay(data.now, tx.closingDate).toLowerCase()}` : ""}>
              <DealLink tx={tx} /> · {nx!.title}
              <p className="text-xs text-muted-foreground">{nx!.because}</p>
            </Row>
          ))}
          {ai.filter(take).map((l, i) => {
            const [path, query] = l.to.split("?");
            const hash = path?.includes("#") ? path.split("#")[1] : undefined;
            const to = (path ?? "/").split("#")[0]!;
            const search = query ? Object.fromEntries(new URLSearchParams(query)) : undefined;
            return (
              <Row key={`ai-${i}`} tone="brand" label={AI_KIND[l.kind] ?? l.kind}
                right={<Link to={to} {...(search ? { search } : {})} {...(hash ? { hash } : {})} className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline">Open <ArrowRight className="size-3" /></Link>}>
                <span className="inline-flex items-center gap-1.5"><Sparkles className="size-3.5 text-brand" /><span className="font-medium">{l.address}</span></span>{" "}
                <span className="text-muted-foreground">· {polished ? l.text.replace(/\s*\((?:one )?metered call[^)]*\)/gi, "").replace(/\s*·\s*Pricing not set/gi, "") : l.text}</span>
              </Row>
            );
          })}
        </ul>
      )}
      {total > LIMIT && (
        <button type="button" className="mt-3 text-xs font-semibold text-primary hover:underline" onClick={() => setAll(!all)}>
          {all ? "Show fewer" : `Show all ${total}`}
        </button>
      )}
      {ai.length > 0 && <p data-proto className="mt-2 text-[11px] text-muted-foreground">AI rows are suggestions waiting for a person; none of them has changed a record.</p>}
    </Card>
  );
}

// ---------------- Agent ----------------
function AgentHome() {
  const data = useData();
  const actor = useActor();
  const { client } = useSession();
  const strict = brokerOSOn(data, client);
  const deals = visibleTransactions(data, actor, client).filter((t) => t.status !== "closed");

  return (
    <div className="space-y-4">
      <SharedNotes />
      <Card
        title="My deals"
        action={
          <Link to="/transactions" className="text-sm font-medium text-primary hover:underline">
            All transactions →
          </Link>
        }
        pad={false}
      >
        {deals.length === 0 ? (
          <EmptyState title="No active deals" />
        ) : (
          <ul className="divide-y divide-border">
            {deals.map((t) => {
              const s = requirementSummary(computeRequirements(t, data, strictFor(data, client, t)));
              const pct = Math.round((s.onFile / Math.max(1, s.total)) * 100);
              return (
                <li key={t.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <DealLink tx={t} />
                    <p className="text-xs text-muted-foreground">
                      {t.status === "fell_through" ? "Fell through" : PHASE_LABEL[t.phase]} ·{" "}
                      {t.closingDate ? `Closing ${shortDate(t.closingDate)}` : "No closing date"}
                    </p>
                  </div>
                  <div className="flex w-36 items-center gap-2">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-secondary">
                      <div className="h-full bg-primary" style={{ width: `${pct}%` }} />
                    </div>
                    <span className="text-xs tabular-nums text-muted-foreground">
                      {s.onFile}/{s.total}
                    </span>
                  </div>
                  {strict && s.requiredNow > 0 ? (
                    <Chip tone="urgent">{s.requiredNow} required now</Chip>
                  ) : (
                    <LaneChip lane={t.lane} />
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}

// ---------------- Reviewer ----------------
function ReviewerHome({ strict }: { strict: boolean }) {
  const data = useData();
  const inReview = data.transactions
    .filter((t) => t.lane === "pending_review")
    .sort((a, b) => (a.closingDate ?? "9").localeCompare(b.closingDate ?? "9"));
  const exemptions = inReview.reduce(
    (n, t) => n + t.exemptions.filter((e) => e.state === "requested").length,
    0,
  );
  const tableSoon = inReview.filter(
    (t) => t.fundingType === "table" && (daysFrom(data.now, t.closingDate) ?? 99) <= 2,
  ).length;
  const corrections = data.transactions.filter((t) => t.lane === "needs_correction");
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Files to review" value={inReview.length} />
        <Stat
          label="Paid at the table, closing ≤ 2 days"
          value={tableSoon}
          tone={tableSoon ? "urgent" : "default"}
        />
        <Stat
          label="Exemptions waiting"
          value={exemptions}
          tone={exemptions ? "warn" : "default"}
        />
        <Stat label="With agents for correction" value={corrections.length} />
      </div>
      <Card
        title={
          <span className="flex items-center gap-2">
            <ClipboardCheck className="size-4 text-primary" /> Review next{" "}
            {strict && <BrokerOSTag />}
          </span>
        }
        action={
          <Link to="/reviews" className="text-sm font-medium text-primary hover:underline">
            Open queue →
          </Link>
        }
        pad={false}
      >
        <FileList data={data} txs={inReview.slice(0, 6)} />
      </Card>
    </div>
  );
}

// ---------------- Office manager / broker / TC ----------------
function LeaderHome({ strict }: { strict: boolean }) {
  const data = useData();
  const actor = useActor();
  const toFund = data.transactions.filter(
    (t) => t.lane === "approved" && nextStage(t.stages) && nextStage(t.stages) !== "approval",
  );
  const blocked = data.transactions.filter(
    (t) => t.lane === "submission_required" && (daysFrom(data.now, t.closingDate) ?? 99) <= 5,
  );
  const inReview = data.transactions.filter((t) => t.lane === "pending_review").length;
  const fell = data.transactions.filter((t) => t.status === "fell_through").length;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="Active deals"
          value={data.transactions.filter((t) => t.status === "active").length}
        />
        <Stat label="In review" value={inReview} />
        <Stat
          label="Payouts & filing"
          value={toFund.length}
          tone={toFund.length ? "warn" : "default"}
        />
        <Stat label="Fell through (open)" value={fell} />
      </div>
      {strict && can(actor, "stage.funding") && (
        <Card
          title={
            <span className="flex items-center gap-2">
              Ready for {actor.role === "tc" ? "review" : "payouts & filing"} <BrokerOSTag />
            </span>
          }
          action={
            <Link to="/payouts" className="text-sm font-medium text-primary hover:underline">
              Open payouts →
            </Link>
          }
          pad={false}
        >
          {toFund.length === 0 ? (
            <EmptyState title="Nothing waiting" />
          ) : (
            <ul className="divide-y divide-border">
              {toFund.map((t) => (
                <li key={t.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                  <div className="min-w-0 flex-1">
                    <DealLink tx={t} />
                    <p className="text-xs text-muted-foreground">
                      {personOf(data, t.agentId)?.name}
                    </p>
                  </div>
                  <FundingChip type={t.fundingType} />
                  <Chip tone="warn">Next: {STAGE_LABEL[nextStage(t.stages)!]}</Chip>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
      <Card title="Closing soon, not yet submitted" pad={false}>
        <FileList data={data} txs={blocked} />
      </Card>
    </div>
  );
}

function FileList({ data, txs }: { data: AppData; txs: AppData["transactions"] }) {
  if (txs.length === 0) return <EmptyState title="Nothing here" />;
  return (
    <ul className="divide-y divide-border">
      {txs.map((t) => {
        const d = daysFrom(data.now, t.closingDate);
        return (
          <li key={t.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5 text-sm">
            <span
              className={cn(
                "w-20 text-xs font-semibold",
                d !== null && d <= 1 ? "text-urgent" : "text-muted-foreground",
              )}
            >
              {relDay(data.now, t.closingDate)}
            </span>
            <div className="min-w-0 flex-1">
              <Link
                to="/reviews/$txId"
                params={{ txId: t.id }}
                className="font-medium hover:text-primary hover:underline"
              >
                {t.address}
              </Link>
              <p className="text-xs text-muted-foreground">{officeOf(data, t.officeId)?.name}</p>
            </div>
            <PersonChip person={personOf(data, t.agentId)} />
            <FundingChip type={t.fundingType} />
          </li>
        );
      })}
    </ul>
  );
}

function Row({
  tone,
  label,
  right,
  children,
}: {
  tone: "urgent" | "warn" | "brand" | "info" | "ok" | "muted";
  label: string;
  right?: ReactNode;
  children: ReactNode;
}) {
  return (
    <li className="flex items-start gap-3">
      <Chip tone={tone} className="mt-0.5 w-24 justify-center">
        {label}
      </Chip>
      <div className="min-w-0 flex-1 text-sm">{children}</div>
      {right && <span className="shrink-0 text-xs text-muted-foreground">{right}</span>}
    </li>
  );
}

/** HR notes the broker chose to share with this agent (critic N14). */
function SharedNotes() {
  const data = useData();
  const actor = useActor();
  const notes = (data.people.find((p) => p.id === actor.id)?.hrNotes ?? []).filter((n) => n.shared);
  if (!notes.length) return null;
  return (
    <div className="surface-card p-4">
      <p className="mb-1 flex items-center gap-2 text-sm font-semibold">
        Notes from your broker <TraceTag id="hr-notes" />
      </p>
      <ul className="space-y-1 text-sm">
        {notes.map((n) => (
          <li key={n.id}>
            {n.text}{" "}
            <span className="text-xs text-muted-foreground">
              · {personOf(data, n.by)?.name}, {shortDate(n.at)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
