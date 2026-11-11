/** Phase 7 Home cards: setup checklists (design choice), start-the-file flags, my production, your tools. */
import { Link } from "@tanstack/react-router";
import { CheckCircle2, Circle, ExternalLink, FileWarning, KeyRound, Link2, MinusCircle } from "lucide-react";
import { Btn, Card, Chip } from "@/components/kit";
import { startFileFromMls } from "@/domain/actions";
import { money as fmtMoney, personOf } from "@/domain/format";
import { can, canIn } from "@/domain/permissions";
import { productionFor, setupFor, startFlags } from "@/domain/story";
import { useActor, useData } from "@/domain/store";
import { TraceTag } from "@/trace/TraceUI";

export function SetupChecklist() {
  const data = useData();
  const actor = useActor();
  const s = setupFor(data, actor);
  if (!s) return null;
  const built = s.steps.filter((x) => x.state !== "not-built");
  const done = built.filter((x) => x.state === "done").length;
  // A brokerage already running sees a one-line summary; a day-one brokerage or a new agent sees the list.
  const compact = !data.setup?.dayOne && done === built.length;
  return (
    <Card className="mb-4" title={<span className="flex items-center gap-2">{s.kind === "broker" ? "Set up your brokerage" : "Get started"} <TraceTag id="setup-checklist" /></span>}
      action={<Chip tone={done === built.length ? "ok" : "brand"}>{done} of {built.length} done</Chip>}>
      {compact ? (
        <p className="text-sm text-muted-foreground" data-testid="setup-compact">Every setup step is done. {s.steps.filter((x) => x.state === "not-built").map((x) => x.label).join(", ")}: not built.</p>
      ) : (
        <ol className="divide-y divide-border" data-testid={`setup-${s.kind}`}>
          {s.steps.map((st) => (
            <li key={st.id} data-testid={`setup-step-${st.id}`} data-state={st.state}>
              <Link to={st.to as never} {...(st.search ? { search: st.search as never } : {})} className="flex items-center gap-3 py-2.5 hover:bg-secondary/40">
                {st.state === "done" ? <CheckCircle2 className="size-5 text-emerald-600" /> : st.state === "not-built" ? <MinusCircle className="size-5 text-muted-foreground" /> : <Circle className="size-5 text-brand" />}
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">{st.label}</span>
                  <span className="block text-xs text-muted-foreground">{st.hint}</span>
                </span>
                <span className="text-xs text-muted-foreground">{st.state === "not-built" ? <Chip tone="muted">Not built</Chip> : st.status}</span>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}

export function StartFlagsCard() {
  const data = useData();
  const actor = useActor();
  const all = startFlags(data);
  const staff = actor.role !== "agent" && can(actor, "reports.view");
  const mine = all.filter((f) => f.listing.agentId === actor.id);
  // Build critic X7: staff see flags for the offices they cover, like the Associates report.
  const list = staff ? all.filter((f) => canIn(actor, "reports.view", f.agent?.officeId ?? "")) : mine;
  if (!list.length) return null;
  const h = data.settings.startDeadlineHours ?? 48;
  return (
    <div data-walk-anchor="start-flags"><Card className="mb-4" title={<span className="flex items-center gap-2"><FileWarning className="size-4 text-amber-600" /> {staff ? "Files not started" : "Start your file"} <TraceTag id="start-file-deadline" /></span>}
      action={<Chip tone="muted">Simulated MLS feed · {h} h rule</Chip>}>
      <ul className="divide-y divide-border" data-testid="start-flags">
        {list.map((f) => (
          <li key={f.listing.mlsId} className="flex flex-wrap items-center gap-3 py-2.5 text-sm">
            <span className="min-w-0 flex-1">
              <span className="font-semibold">{f.listing.address}</span>{" "}
              <span className="text-muted-foreground">· {f.trigger === "purchase" ? "under contract" : "on the market"} {f.hours} h ago, no file ({f.over} h past the {h} h deadline){staff ? ` · ${f.agent?.name ?? f.listing.agentId}` : ""}</span>
            </span>
            {f.listing.agentId === actor.id && (
              <Btn size="sm" onClick={() => startFileFromMls(f.listing.mlsId)}>Start the file</Btn>
            )}
          </li>
        ))}
      </ul>
    </Card></div>
  );
}

export function MyProduction() {
  const data = useData();
  const actor = useActor();
  const row = productionFor(data).find((r) => r.agent.id === actor.id);
  if (!row) return null;
  return (
    <div data-walk-anchor="production"><Card className="mb-4" title={<span className="flex items-center gap-2">My production this year <TraceTag id="referral-production" /></span>}>
      <div className="grid grid-cols-3 gap-3 text-sm" data-testid="my-production">
        <div><p className="text-xs text-muted-foreground">Volume closed</p><p className="text-lg font-semibold tabular-nums">{fmtMoney(row.volume)}</p></div>
        <div><p className="text-xs text-muted-foreground">Closings</p><p className="text-lg font-semibold tabular-nums">{row.units}{row.referrals.length ? <span className="ml-1 text-xs font-normal text-muted-foreground">+ {row.referrals.length} referral{row.referrals.length === 1 ? "" : "s"}, not decided</span> : null}</p></div>
        <div><p className="text-xs text-muted-foreground">Referral fees</p><p className="text-lg font-semibold tabular-nums">{fmtMoney(row.referralFees)}</p></div>
      </div>
      {row.referrals.map((r) => {
        const closing = data.transactions.find((t) => t.id === r.referralOf);
        return (
          <p key={r.id} className="mt-2 text-xs text-muted-foreground" data-testid="my-referral">
            Referral on {r.address}: {fmtMoney(r.referralFee ?? 0)} fee. The sale volume counts to {personOf(data, closing?.agentId)?.name ?? "the closing agent"}, who closed it. Whether a referral also counts as one of your closings is not decided yet.
          </p>
        );
      })}
    </Card></div>
  );
}

export function YourTools() {
  const data = useData();
  const actor = useActor();
  const links = (data.settings.quickLinks ?? []).filter((l) => l.audience === "all" || actor.role !== "agent");
  const sso = data.settings.ssoTiles ?? [];
  if (!links.length && !sso.length) return null;
  return (
    <Card className="mt-4" title={<span className="flex items-center gap-2">Your tools <TraceTag id="integrations-page" /></span>} action={<Link to="/integrations" className="text-xs font-semibold text-brand">Manage</Link>}>
      <div className="flex flex-wrap gap-2" data-testid="your-tools">
        {sso.map((t) => (
          <a key={t.id} href={t.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full bg-brand-soft px-3 py-1.5 text-xs font-semibold" title="Single sign-on (simulated: no sign-in is passed)">
            <KeyRound className="size-3" /> {t.label}
          </a>
        ))}
        {links.map((l) => (
          <a key={l.id} href={l.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs">
            <Link2 className="size-3" /> {l.label} <ExternalLink className="size-3 text-muted-foreground" />
          </a>
        ))}
      </div>
    </Card>
  );
}
