import { TraceTag } from "@/trace/TraceUI";
import type { ReactNode } from "react";
import { RecoveryNudge } from "@/features/lwa/RecoveryNudge";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  FileSearch,
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  ClipboardCheck,
  Megaphone,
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
import { AiHomeSummary } from "@/features/ai/AiHomeSummary";
import { audienceOf } from "@/domain/queue";
import { computeRequirements, PHASE_LABEL, requirementSummary } from "@/domain/requirements";
import { useActor, useData, useSession } from "@/domain/store";
import type { AppData, Person } from "@/domain/types";
import { cn } from "@/lib/utils";
import { SponsoredSlot } from "@/features/home/SponsoredSlot";
import { CommunitySnippet } from "@/features/home/CommunitySnippet";
import { CapProgressCard } from "@/features/funding/CapLedger";
import { NextOnYourDeals } from "@/features/transaction/NextAction";
import { MyProduction, SetupChecklist, StartFlagsCard, YourTools } from "@/features/story/HomeCards";

export const Route = createFileRoute("/")({
  head: () => ({ meta: [{ title: "Home | Foundation" }] }),
  component: Home,
});

/** Home is rebuilt per role on the shared model: what needs me, then my work, then the brokerage. */
function Home() {
  const data = useData();
  const actor = useActor();
  const { client } = useSession();
  const strict = brokerOSOn(data, client);
  const hour = new Date(data.now).getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const staffView = client !== "personal" && actor.role !== "agent";

  return (
    <FoundationShell aspen="column" aspenExtras={<UpcomingCard />}>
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
          {client !== "personal"
            ? `Summit Realty Group · ${officeOf(data, actor.officeId)?.name}`
            : "Personal"}
        </p>
      </div>
      <RecoveryNudge />
      {client !== "personal" && strict && <SetupChecklist />}
      {client !== "personal" && strict && <StartFlagsCard />}
      {client !== "personal" && actor.role === "agent" && <MyProduction />}

      {/* Home banner at the top (Dan, Oct 31). Agents only; compact so their work stays in view. */}
      {client !== "personal" && strict && <SponsoredSlot />}

      <SecondPassBanner />

      {/* 4c (I): what the AI has for this person, with the place each item applies. */}
      {client !== "personal" && strict && <AiHomeSummary />}

      {!staffView && <AgentHome />}
      {staffView && actor.role === "reviewer" && <ReviewerHome strict={strict} />}
      {staffView &&
        (actor.role === "office_manager" || actor.role === "broker" || actor.role === "tc") && (
          <LeaderHome strict={strict} />
        )}

      {client !== "personal" && strict && <NoticesModule />}
      {client !== "personal" && strict && (
        <div className="mt-4 space-y-4">
          <div data-walk-anchor="cap"><CapProgressCard /></div>
          <YourTools />
          <CommunitySnippet />
        </div>
      )}
    </FoundationShell>
  );
}

/** Prototype-only: what changed since the first pass, for reviewers flipping between them. */
function SecondPassBanner() {
  const { trace } = useSession();
  return (
    <p className="mb-5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-muted-foreground">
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

// ---------------- Agent ----------------
function AgentHome() {
  const data = useData();
  const actor = useActor();
  const { client } = useSession();
  const strict = brokerOSOn(data, client);
  const deals = visibleTransactions(data, actor, client).filter((t) => t.status !== "closed");
  const corrections = data.tasks.filter(
    (t) => t.assigneeId === actor.id && !t.done && t.source === "review",
  );
  const missing = deals
    // Per deal: the brokerage's rules never apply to a deal the person's own client owns (phase 5, critic X11).
    .map((t) => ({ t, s: requirementSummary(computeRequirements(t, data, strictFor(data, client, t))) }))
    .filter((x) => x.s.requiredNow > 0 && strictFor(data, client, x.t));
  const acks = strict
    ? data.notices.filter(
        (n) =>
          n.requireAck && !n.acks[actor.id] && audienceOf(data, n).some((p) => p.id === actor.id),
      )
    : [];

  return (
    <div className="space-y-4">
      <SharedNotes />
      {/* Lab 4a-exploratory H3 (hypothesis): one next thing per deal, ahead of the lists. */}
      <NextOnYourDeals />
      <Card
        title={
          <span className="flex items-center gap-2">
            <AlertTriangle className="size-4 text-urgent" /> Needs your attention
          </span>
        }
        className={corrections.length + missing.length + acks.length ? "priority-card" : ""}
      >
        {corrections.length + missing.length + acks.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            You're clear. Nothing needs you right now.
          </p>
        ) : (
          <ul className="space-y-2.5">
            {corrections.map((c) => {
              const tx = data.transactions.find((t) => t.id === c.txId);
              return (
                <Row key={c.id} tone="urgent" label="Correction" right={relDay(data.now, c.due)}>
                  <span className="font-medium">{c.title}</span>
                  {tx && (
                    <>
                      {" · "}
                      <DealLink tx={tx} tab="documents" className="text-sm font-normal" />
                    </>
                  )}
                  {c.detail && <p className="text-xs text-muted-foreground">{c.detail}</p>}
                </Row>
              );
            })}
            {missing.map(({ t, s }) => (
              <Row
                key={t.id}
                tone="warn"
                label="Required now"
                right={
                  t.closingDate ? `Closing ${relDay(data.now, t.closingDate).toLowerCase()}` : ""
                }
              >
                <DealLink tx={t} tab="documents" /> · {s.requiredNow} document
                {s.requiredNow === 1 ? "" : "s"} needed before you can submit
              </Row>
            ))}
            {acks.map((n) => (
              <Row
                key={n.id}
                tone="brand"
                label="Notice"
                right={
                  <button
                    className="text-xs font-semibold text-primary hover:underline"
                    onClick={() => ackNotice(n.id)}
                  >
                    Acknowledge
                  </button>
                }
              >
                <span className="font-medium">{n.title}</span>
              </Row>
            ))}
          </ul>
        )}
      </Card>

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
  tone: "urgent" | "warn" | "brand";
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

// ---------------- Brokerage modules ----------------
function NoticesModule() {
  const data = useData();
  const actor = useActor();
  const mine = data.notices
    .filter((n) => audienceOf(data, n).some((p: Person) => p.id === actor.id))
    .slice(0, 3);
  return (
    <Card
      className="mt-4"
      title={
        <span className="flex items-center gap-2">
          <Megaphone className="size-4 text-brand" /> From your brokerage
        </span>
      }
      action={
        <Link to="/notices" className="text-sm font-medium text-primary hover:underline">
          All notices →
        </Link>
      }
    >
      <ul className="space-y-3">
        {mine.map((n) => (
          <li key={n.id} className="flex items-start gap-3">
            <PersonChip person={personOf(data, n.fromId)} />
            <div className="min-w-0 flex-1 text-sm">
              <p className="font-medium">{n.title}</p>
              <p className="text-xs text-muted-foreground">{n.body}</p>
            </div>
            {n.requireAck &&
              (n.acks[actor.id] ? (
                <Chip tone="ok">Acknowledged</Chip>
              ) : (
                <Chip tone="warn">Needs acknowledgement</Chip>
              ))}
          </li>
        ))}
      </ul>
    </Card>
  );
}

function UpcomingCard() {
  const data = useData();
  const actor = useActor();
  const { client } = useSession();
  const myTx = new Set(visibleTransactions(data, actor, client).map((t) => t.id));
  const now = new Date(data.now);
  const upcoming = data.events
    .filter((e) => new Date(e.start) >= new Date(now.toDateString()))
    .filter((e) => (e.kind === "deal" ? e.txId && myTx.has(e.txId) : client !== "personal"))
    .sort((a, b) => a.start.localeCompare(b.start))
    .slice(0, 6);
  return (
    <section className="surface-card p-4">
      <div className="mb-2 flex items-center gap-2">
        <CalendarDays className="size-4 text-primary" />
        <h2 className="text-sm font-semibold">Coming up</h2>
        <Link to="/calendar" className="ml-auto text-xs font-medium text-primary hover:underline">
          Calendar <ArrowRight className="inline size-3" />
        </Link>
      </div>
      <ul className="space-y-2">
        {upcoming.map((e) => (
          <li key={e.id} className="flex items-center gap-3 text-sm">
            <span className="w-14 shrink-0 text-xs font-semibold text-muted-foreground">
              {shortDate(e.start)}
            </span>
            {e.txId ? (
              <Link
                to="/transactions/$txId"
                params={{ txId: e.txId }}
                search={{}}
                className="min-w-0 flex-1 truncate hover:text-primary"
              >
                {e.title}
              </Link>
            ) : (
              <span className="min-w-0 flex-1 truncate">{e.title}</span>
            )}
          </li>
        ))}
      </ul>
      <p className="mt-3 flex items-center gap-1.5 border-t border-border pt-2 text-[11px] text-muted-foreground">
        <Sparkles className="size-3" /> Aspen summaries are out of scope for this POC.
      </p>
    </section>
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
