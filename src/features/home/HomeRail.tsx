/**
 * Home, reorganised (Dan, 2026-11-16): the main column is work to do, the right rail is things to glance at.
 * Rail order: quick links, (Ask Aspen), cap, production, coming up, from your brokerage, get started.
 * Layout only: every card reads the same domain functions it read before, and keeps its walk anchor and test id.
 */
import { useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, CalendarDays, CheckCircle2, Circle, ExternalLink, KeyRound, LifeBuoy, Link2, Megaphone, MinusCircle, PiggyBank, Sparkles, TrendingUp, X } from "lucide-react";
import { Chip, PersonChip } from "@/components/kit";
import { lwaSnoozeRecovery } from "@/domain/actions";
import { capStatus } from "@/domain/cap";
import { money, personOf, relDay, shortDate } from "@/domain/format";
import { lwaNow, recoveryNudge } from "@/domain/lwa";
import { visibleTransactions } from "@/domain/permissions";
import { audienceOf } from "@/domain/queue";
import { productionFor, setupFor } from "@/domain/story";
import { useActor, useData, useSession } from "@/domain/store";
import type { Person } from "@/domain/types";
import { CapBar, ProposedTag } from "@/features/funding/CapLedger";
import { TraceTag } from "@/trace/TraceUI";

function RailCard({ icon, title, action, children, className = "" }: { icon?: ReactNode; title: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`surface-card p-4 ${className}`}>
      <div className="mb-2.5 flex items-center gap-2">
        {icon}
        <h2 className="text-sm font-semibold">{title}</h2>
        {action && <span className="ml-auto flex items-center gap-2 text-xs">{action}</span>}
      </div>
      {children}
    </section>
  );
}
const railLink = "text-xs font-medium text-primary hover:underline";

/** Quick links and single sign-on tiles the brokerage manages (phase 7), as a compact grid at the top of the rail. */
export function QuickLinksCard() {
  const data = useData();
  const actor = useActor();
  const links = (data.settings.quickLinks ?? []).filter((l) => l.audience === "all" || actor.role !== "agent");
  const sso = data.settings.ssoTiles ?? [];
  const [all, setAll] = useState(false);
  if (!links.length && !sso.length) return null;
  // Six tiles keep the rail short; the rest are one click away.
  const MAX = 6;
  const count = sso.length + links.length;
  const ssoShown = all ? sso : sso.slice(0, MAX);
  const linksShown = all ? links : links.slice(0, Math.max(0, MAX - ssoShown.length));
  const tile = "flex min-w-0 items-center gap-2 rounded-xl border border-border bg-surface px-2.5 py-2 text-xs font-medium transition-colors hover:border-primary/40 hover:bg-accent";
  return (
    <RailCard icon={<Link2 className="size-4 text-primary" />} title={<span className="flex items-center gap-2">Quick links <TraceTag id="integrations-page" /></span>}
      action={<Link to="/integrations" className={railLink}>Manage</Link>}>
      <div className="grid grid-cols-2 gap-2" data-testid="your-tools">
        {ssoShown.map((t) => (
          <a key={t.id} href={t.url} target="_blank" rel="noreferrer" className={tile} title="Single sign-on (simulated: no sign-in is passed)">
            <span className="grid size-6 shrink-0 place-items-center rounded-lg bg-brand-soft"><KeyRound className="size-3.5" /></span>
            <span className="truncate">{t.label}</span>
          </a>
        ))}
        {linksShown.map((l) => (
          <a key={l.id} href={l.url} target="_blank" rel="noreferrer" className={tile} title={l.label}>
            <span className="grid size-6 shrink-0 place-items-center rounded-lg bg-secondary"><ExternalLink className="size-3.5 text-muted-foreground" /></span>
            <span className="truncate">{l.label}</span>
          </a>
        ))}
      </div>
      {count > MAX && (
        <button type="button" onClick={() => setAll(!all)} className="mt-2.5 text-xs font-semibold text-primary hover:underline" data-testid="quick-links-more">
          {all ? "Show fewer" : `Show all ${count}`}
        </button>
      )}
    </RailCard>
  );
}

/** The agent's cap, compact. Same figures as the wide card it replaces on Home. */
export function CapRailCard() {
  const data = useData();
  const actor = useActor();
  if (!data.settings.capTracking || actor.role !== "agent") return null;
  const st = capStatus(data, actor.id);
  if (!st) return null;
  return (
    <div data-walk-anchor="cap">
      <RailCard icon={<PiggyBank className="size-4 text-primary" />} title="Your cap" action={<ProposedTag />}>
        <p className="text-2xl font-semibold tabular-nums leading-tight" data-testid="cap-headline">
          {st.hit ? "Cap met" : money(st.remaining)}
          {!st.hit && <span className="ml-1.5 text-sm font-normal text-muted-foreground">to go</span>}
        </p>
        <div className="mt-2"><CapBar pct={st.pct} hit={st.hit} /></div>
        <p className="mt-2 text-xs text-muted-foreground">
          {money(st.paid)} of {money(st.cap)} taken this year on your {st.plan.label}
          {st.cap !== st.plan.cap ? ` (prorated: you joined ${relDay(data.now, st.plan.joinedAt)})` : ""}.{" "}
          {st.hit ? `Your deals now pay at ${100 - st.plan.postCapPct}%.` : "When you reach it, the last split is cut to the remainder and you'll be told."}
        </p>
      </RailCard>
    </div>
  );
}

/** My production this year, compact (phase 7: a referral counts its fee, not the sale volume). */
export function ProductionRailCard() {
  const data = useData();
  const actor = useActor();
  const row = productionFor(data).find((r) => r.agent.id === actor.id);
  if (!row) return null;
  return (
    <div data-walk-anchor="production">
      <RailCard icon={<TrendingUp className="size-4 text-primary" />} title={<span className="flex items-center gap-2">My production <TraceTag id="referral-production" /></span>}
        action={<span className="text-muted-foreground">This year</span>}>
        <div className="grid grid-cols-3 gap-2" data-testid="my-production">
          <div><p className="text-[11px] text-muted-foreground">Volume</p><p className="text-sm font-semibold tabular-nums">{money(row.volume)}</p></div>
          <div><p className="text-[11px] text-muted-foreground">Closings</p><p className="text-sm font-semibold tabular-nums">{row.units}</p></div>
          <div><p className="text-[11px] text-muted-foreground">Referral fees</p><p className="text-sm font-semibold tabular-nums">{money(row.referralFees)}</p></div>
        </div>
        {row.referrals.map((r) => {
          const closing = data.transactions.find((t) => t.id === r.referralOf);
          return (
            <p key={r.id} className="mt-2 text-[11px] text-muted-foreground" data-testid="my-referral">
              Referral on {r.address}: {money(r.referralFee ?? 0)} fee. The sale volume counts to {personOf(data, closing?.agentId)?.name ?? "the closing agent"}, who closed it. Whether a referral also counts as one of your closings is not decided yet.
            </p>
          );
        })}
      </RailCard>
    </div>
  );
}

export function UpcomingCard() {
  const data = useData();
  const actor = useActor();
  const { client } = useSession();
  const myTx = new Set(visibleTransactions(data, actor, client).map((t) => t.id));
  const now = new Date(data.now);
  const upcoming = data.events
    .filter((e) => new Date(e.start) >= new Date(now.toDateString()))
    .filter((e) => (e.kind === "deal" ? e.txId && myTx.has(e.txId) : client !== "personal"))
    .sort((a, b) => a.start.localeCompare(b.start))
    .slice(0, 5);
  if (!upcoming.length) return null;
  return (
    <RailCard icon={<CalendarDays className="size-4 text-primary" />} title="Coming up"
      action={<Link to="/calendar" className={railLink}>Calendar <ArrowRight className="inline size-3" /></Link>}>
      <ul className="space-y-2">
        {upcoming.map((e) => (
          <li key={e.id} className="flex items-center gap-3 text-sm">
            <span className="w-12 shrink-0 text-xs font-semibold text-muted-foreground">{shortDate(e.start)}</span>
            {e.txId ? (
              <Link to="/transactions/$txId" params={{ txId: e.txId }} search={{}} className="min-w-0 flex-1 truncate hover:text-primary">{e.title}</Link>
            ) : (
              <span className="min-w-0 flex-1 truncate">{e.title}</span>
            )}
          </li>
        ))}
      </ul>
      <p data-proto className="mt-3 flex items-center gap-1.5 border-t border-border pt-2 text-[11px] text-muted-foreground">
        <Sparkles className="size-3" /> Aspen summaries are out of scope for this POC.
      </p>
    </RailCard>
  );
}

/** Notices from the brokerage. One still waiting for this person's acknowledgement is in "Needs you", so it is not repeated here. */
export function NoticesRailCard() {
  const data = useData();
  const actor = useActor();
  const mine = data.notices
    .filter((n) => audienceOf(data, n).some((p: Person) => p.id === actor.id))
    .filter((n) => !(n.requireAck && !n.acks[actor.id]))
    .slice(0, 3);
  if (!mine.length) return null;
  return (
    <RailCard icon={<Megaphone className="size-4 text-brand" />} title="From your brokerage" action={<Link to="/notices" className={railLink}>All notices</Link>}>
      <ul className="space-y-3" data-testid="home-notices">
        {mine.map((n) => (
          <li key={n.id} className="text-sm">
            <p className="font-medium leading-snug">{n.title}</p>
            <p className="line-clamp-2 text-xs text-muted-foreground">{n.body}</p>
            <p className="mt-1 flex items-center gap-2 text-[11px] text-muted-foreground">
              <PersonChip person={personOf(data, n.fromId)} />
              {n.requireAck && <Chip tone="ok">Acknowledged</Chip>}
            </p>
          </li>
        ))}
      </ul>
    </RailCard>
  );
}

/**
 * Get started: the setup checklist (phase 7) with the "add a way back in" prompt (phase 5) folded in, because both are
 * onboarding. A brokerage that is set up sees one line; a person with no checklist and no prompt sees nothing.
 * `place` says where it is rendered: a day-one brokerage gets it at the top of the main column, everyone else in the rail.
 */
export function GetStarted({ place }: { place: "main" | "rail" }) {
  const data = useData();
  const actor = useActor();
  const s = setupFor(data, actor);
  const lwa = data.lwa;
  const acc = lwa?.accounts.find((a) => a.personId === actor.id);
  const nudge = Boolean(lwa && acc && lwa.session?.lwaId === acc.id && recoveryNudge(lwa, acc, lwaNow(data)) === "work-email");
  const dayOne = Boolean(data.setup?.dayOne);
  if ((place === "main") !== dayOne) return null;
  if (!s && !nudge) return null;
  const steps = s?.steps ?? [];
  const built = steps.filter((x) => x.state !== "not-built");
  const done = built.filter((x) => x.state === "done").length;
  const allDone = built.length > 0 && done === built.length;
  // The agent's checklist already has a Profile step for the same thing; anyone else gets the prompt as its own row.
  const hasProfileStep = steps.some((x) => x.id === "profile");
  const why = acc ? `You sign in with a work address (${acc.email}). If it is ever switched off you would lose your account.` : "";
  const title = s?.kind === "broker" ? "Set up your brokerage" : s ? "Get started" : "Finish your account";
  const row = "flex items-center gap-3 py-2.5 hover:bg-secondary/40";
  const body = (
    <>
      {s && allDone && !dayOne ? (
        <p className="text-xs text-muted-foreground" data-testid="setup-compact">
          Every setup step is done.{steps.some((x) => x.state === "not-built") ? ` ${steps.filter((x) => x.state === "not-built").map((x) => x.label).join(", ")}: not built.` : ""}
        </p>
      ) : s ? (
        <ol className="divide-y divide-border" data-testid={`setup-${s.kind}`}>
          {steps.filter((st) => place === "main" || st.state !== "done").map((st) => {
            const prompt = nudge && st.id === "profile" && st.state !== "done";
            return (
              <li key={st.id} data-testid={`setup-step-${st.id}`} data-state={st.state}>
                <Link to={st.to as never} {...(st.search ? { search: st.search as never } : {})} className={row}>
                  {st.state === "done" ? <CheckCircle2 className="size-5 shrink-0 text-emerald-600" /> : st.state === "not-built" ? <MinusCircle className="size-5 shrink-0 text-muted-foreground" /> : <Circle className="size-5 shrink-0 text-brand" />}
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold">{st.label}</span>
                    <span className="block text-xs text-muted-foreground">{prompt ? `${why} Add a personal email or mobile as a way back in.` : st.hint}</span>
                  </span>
                  {place === "main" && <span className="text-xs text-muted-foreground">{st.state === "not-built" ? <Chip tone="muted">Not built</Chip> : st.status}</span>}
                  {place === "rail" && st.state === "not-built" && <Chip tone="muted">Not built</Chip>}
                </Link>
                {prompt && <span data-testid="recovery-nudge" className="sr-only">Add a way back in</span>}
              </li>
            );
          })}
          {place === "rail" && done > 0 && (
            <li className="flex items-start gap-3 py-2.5 text-xs text-muted-foreground" data-testid="setup-done-line">
              <CheckCircle2 className="size-5 shrink-0 text-emerald-600" />
              <span className="min-w-0 flex-1 pt-0.5">Done: {steps.filter((x) => x.state === "done").map((x) => x.label).join(", ")}</span>
            </li>
          )}
        </ol>
      ) : null}
      {nudge && !hasProfileStep && (
        <div data-testid="recovery-nudge" className={`flex items-start gap-3 ${s ? "border-t border-border pt-2.5" : ""}`}>
          <LifeBuoy className="mt-0.5 size-5 shrink-0 text-warn" />
          <span className="min-w-0 flex-1">
            <Link to="/account" className="block text-sm font-semibold hover:text-primary">Add a way back in</Link>
            <span className="block text-xs text-muted-foreground">{why} Add a personal email or mobile.</span>
          </span>
          <TraceTag id="recovery-contact" />
          <button type="button" aria-label="Remind me later" title="Remind me in two weeks" onClick={() => lwaSnoozeRecovery()} className="rounded p-1 text-muted-foreground hover:bg-secondary"><X className="size-4" /></button>
        </div>
      )}
    </>
  );
  const head = <span className="flex items-center gap-2">{title} {s && <TraceTag id="setup-checklist" />}</span>;
  const count = s ? <Chip tone={allDone ? "ok" : "brand"}>{done} of {built.length} done</Chip> : null;
  if (place === "rail") return <RailCard icon={<CheckCircle2 className="size-4 text-primary" />} title={head} action={count}>{body}</RailCard>;
  return (
    <section className="surface-card mb-4 p-5">
      <div className="mb-1 flex items-center gap-2"><h2 className="text-[15px] font-semibold">{head}</h2><span className="ml-auto">{count}</span></div>
      {body}
    </section>
  );
}
