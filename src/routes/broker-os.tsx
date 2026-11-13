/**
 * Run 8: the corporate page (mock marketing page) from positioning v2, DRAFT 2. The draft is not approved (D22 is
 * still the locked positioning) and the page says so. Every claim comes from src/domain/claims.ts: it opens the walk
 * step that shows it, or says In development, or names the separate Lone Wolf product that does it today, or is a
 * target. A status table answers three questions per step of the chain: available today, joined, in this prototype.
 * No competitor is named. `?for=affiliate` is the franchise-affiliate variant; it never mentions a brand.
 * Fictional demo data; no customer names, quotes or numbers.
 */
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Check, Play } from "lucide-react";
import { AFFILIATE, AUDIENCE, CLAIMS, DRAFT_NOTE, LEAD_MEASURE, LINE, STATUS, statusAbove, STATUS_SOURCE, SUBLINE, SUBLINE_STATUS, WHAT, type Claim, type StepRef } from "@/domain/claims";
import { WALKS, replayTo, stepIndex, type WalkId } from "@/domain/walks";
import { useStartWalk, useWalkNav } from "@/features/story/CoachBar";
import { getState } from "@/domain/store";
import { startDayOne } from "@/domain/actions";

export const Route = createFileRoute("/broker-os")({
  validateSearch: (s: Record<string, unknown>): { for?: "affiliate" } => (s["for"] === "affiliate" ? { for: "affiliate" } : {}),
  head: () => ({ meta: [{ title: "Lone Wolf Broker OS" }] }),
  component: CorporatePage,
});

const PILLARS: Array<{ id: WalkId; section: Claim["section"]; name: string; head: string }> = [
  { id: "rules", section: "rules", name: "Rules", head: "The file is right before it pays" },
  { id: "pay", section: "pay", name: "Pay", head: "Entered once, paid from the approved file" },
  { id: "people", section: "people", name: "People", head: "One invitation, the same setup in every office" },
];
const walkOf = (id: WalkId) => WALKS.find((w) => w.id === id)!;

function Pill({ kind, children }: { kind: "dev" | "today" | "sim" | "target"; children: React.ReactNode }) {
  const tone = kind === "dev" ? "bg-amber-100 text-amber-900" : kind === "today" ? "bg-emerald-100 text-emerald-900" : kind === "sim" ? "bg-violet-100 text-violet-900" : "bg-slate-200 text-slate-800";
  return <span className={`ml-2 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ${tone}`} data-claim-label={kind}>{children}</span>;
}

/** Opens the walk at the step (replayed from the seed, so Back still works step by step). */
function SeeIt({ at, label = "See it" }: { at: StepRef; label?: string }) {
  const go = useWalkNav();
  const n = stepIndex(at.id, at.step);
  return (
    <button type="button" data-claim-step={`${at.id}:${at.step}`} title={`Opens step ${n} of “${walkOf(at.id).title}” (resets the demo data)`}
      className="ml-2 text-[12px] font-semibold text-sky-700 underline-offset-2 hover:underline"
      onClick={() => { replayTo(at.id, n); go(walkOf(at.id).steps[n - 1]!.nav(getState().data)); }}>
      {label} ▸
    </button>
  );
}

function ClaimLine({ c }: { c: Claim }) {
  return (
    <li className="flex items-start gap-2 py-1 text-[15px]" data-claim={c.id}>
      {c.inDevelopment ? <span className="mt-2 size-2 shrink-0 rounded-full border border-amber-500" aria-hidden /> : <Check className="mt-1 size-4 shrink-0 text-emerald-600" />}
      <span className="min-w-0">
        {c.text}
        {c.inDevelopment && <Pill kind="dev">In development</Pill>}
        {c.today && <Pill kind="today">Separate products today</Pill>}
        {c.walk && <SeeIt at={c.walk} />}
        {c.simulatedAt && <SeeIt at={c.simulatedAt} label="See it simulated" />}
      </span>
    </li>
  );
}

function CorporatePage() {
  const start = useStartWalk();
  const affiliate = Route.useSearch().for === "affiliate";
  const by = (s: Claim["section"]) => CLAIMS.filter((c) => c.section === s);
  const hero = affiliate ? AFFILIATE : { line: LINE, subline: SUBLINE, audience: AUDIENCE };
  return (
    <div className="min-h-screen bg-[#0f1e2e] text-white" data-variant={affiliate ? "affiliate" : "independent"}>
      <div className="bg-amber-300 px-4 py-1.5 text-center text-xs font-semibold text-[#0f1e2e]" data-testid="draft-note">{DRAFT_NOTE}</div>
      <header className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-5 md:px-8">
        <span className="text-lg font-bold tracking-tight">Lone Wolf <span className="text-sky-300">Broker OS</span></span>
        <nav className="flex items-center gap-2 text-sm" aria-label="Who this page is for">
          <Link to="/broker-os" search={{}} className={`rounded-full px-3 py-1.5 font-semibold ${affiliate ? "text-white/70 hover:bg-white/10" : "bg-white/15"}`} data-testid="variant-independent">Independent brokerage</Link>
          <Link to="/broker-os" search={{ for: "affiliate" }} className={`rounded-full px-3 py-1.5 font-semibold ${affiliate ? "bg-white/15" : "text-white/70 hover:bg-white/10"}`} data-testid="variant-affiliate">Franchise affiliate</Link>
          <Link to="/" className="rounded-full border border-white/30 px-4 py-1.5 font-semibold hover:bg-white/10">Open the demo</Link>
        </nav>
      </header>

      <section className="mx-auto max-w-6xl px-4 pb-14 pt-6 md:px-8">
        <h1 className="max-w-3xl text-4xl font-bold leading-tight tracking-tight md:text-6xl" data-testid="hero-line">{hero.line}</h1>
        <p className="mt-5 max-w-2xl text-lg text-white/85" data-testid="subline">{hero.subline}{affiliate && <> <Pill kind="dev">In development</Pill></>}</p>
        {affiliate && <p className="mt-3 max-w-2xl text-lg text-white/85">{LINE} {SUBLINE}</p>}
        <p className="mt-2 max-w-2xl text-sm text-amber-200" data-testid="subline-status">{SUBLINE_STATUS}</p>
        <p className="mt-5 max-w-2xl text-base font-semibold text-sky-200" data-testid="audience">{hero.audience}</p>
        <p className="mt-2 max-w-2xl text-base text-white/85" data-testid="lead-measure"><b>{LEAD_MEASURE}.</b> That is the measure this is built around; it is a target, with no number yet.</p>
        <div className="mt-7 flex flex-wrap gap-3">
          <button type="button" onClick={() => start("ledger")} className="inline-flex items-center gap-2 rounded-full bg-sky-300 px-5 py-2.5 text-sm font-bold text-[#0f1e2e] hover:bg-sky-200" data-testid="see-ledger">
            <Play className="size-4" /> See one deal, entered once
          </button>
          {PILLARS.map((p) => (
            <button key={p.id} type="button" onClick={() => start(p.id)} className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-[#0f1e2e] hover:bg-sky-100" data-testid={`see-${p.id}`}>
              <Play className="size-4" /> See {p.name}
            </button>
          ))}
        </div>
        <p className="mt-3 text-xs text-white/60">Each button starts a guided walk in the demo and resets the demo data first.</p>
      </section>

      <main className="bg-white text-[#0f1e2e]">
        {affiliate && (
          <section className="mx-auto max-w-6xl px-4 pt-14 md:px-8" data-testid="affiliate-section">
            <h2 className="text-2xl font-bold">Yours, whatever changes around you</h2>
            <ul className="mt-4 max-w-3xl">{by("affiliate").map((c) => <ClaimLine key={c.id} c={c} />)}</ul>
          </section>
        )}

        <section className="mx-auto max-w-6xl px-4 py-14 md:px-8">
          <h2 className="text-2xl font-bold">Every deal is entered more than once, and rules only hold when staff chase</h2>
          <ul className="mt-5 grid gap-x-10 md:grid-cols-2">{by("pain").map((c) => <ClaimLine key={c.id} c={c} />)}</ul>
        </section>

        <section className="bg-slate-50">
          <div className="mx-auto max-w-6xl px-4 py-14 md:px-8">
            <h2 className="text-2xl font-bold">What it is</h2>
            <p className="mt-3 max-w-3xl text-[17px]" data-testid="what-it-is">{WHAT} <Pill kind="dev">In development</Pill></p>
            <div className="mt-8 grid gap-5 md:grid-cols-3">
              {PILLARS.map((p, i) => (
                <div key={p.id} className="flex flex-col rounded-2xl border border-slate-200 bg-white p-6" data-testid={`pillar-${p.id}`}>
                  <p className="text-xs font-bold uppercase tracking-wider text-sky-700">{i + 1} · {p.name}</p>
                  <h3 className="mt-1 text-xl font-bold">{p.head}</h3>
                  <ul className="mt-3 flex-1">{by(p.section).map((c) => <ClaimLine key={c.id} c={c} />)}</ul>
                  <p className="mt-3 text-xs text-slate-600">Target: {walkOf(p.id).measure}.</p>
                  <button type="button" onClick={() => start(p.id)} className="mt-3 inline-flex items-center justify-center gap-2 rounded-full bg-[#0f1e2e] px-4 py-2 text-sm font-semibold text-white" data-testid={`see-it-${p.id}`}>
                    <Play className="size-4" /> See it: {walkOf(p.id).title.toLowerCase()}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-14 md:px-8" data-testid="status-table">
          <h2 className="text-2xl font-bold">What is real today</h2>
          <p className="mt-2 max-w-3xl text-[15px] font-semibold" data-testid="status-above">{statusAbove()}</p>
          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-300 text-xs uppercase tracking-wider text-slate-600">
                  <th className="py-2 pr-4">Step</th>
                  <th className="py-2 pr-4">Available today, as a separate Lone Wolf product</th>
                  <th className="py-2 pr-4">Joined into one file</th>
                  <th className="py-2">In this prototype</th>
                </tr>
              </thead>
              <tbody>
                {STATUS.map((r) => (
                  <tr key={r.id} className="border-b border-slate-200 align-top" data-status={r.id}>
                    <td className="py-2 pr-4 font-semibold">{r.step}</td>
                    <td className="py-2 pr-4" data-col="today">{r.today ?? <span className="text-slate-500">Not available today</span>}</td>
                    <td className="py-2 pr-4" data-col="joined"><Pill kind="dev">In development</Pill></td>
                    <td className="py-2" data-col="proto">
                      {r.protoKind === "none" ? <span className="text-slate-500">Not shown</span>
                        : r.protoKind === "named" ? <>Named, not shown{r.proto && <SeeIt at={r.proto} label="Where" />}</>
                        : r.protoKind === "simulated" ? <><Pill kind="sim">Simulated</Pill>{r.proto && <SeeIt at={r.proto} />}</>
                        : <>Shown{r.proto && <SeeIt at={r.proto} />}</>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 max-w-3xl text-xs text-slate-600" data-testid="status-source">{STATUS_SOURCE}</p>
        </section>

        <section className="bg-slate-50">
          <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 md:grid-cols-2 md:px-8">
            <div>
              <h2 className="text-2xl font-bold">Why Lone Wolf</h2>
              <ul className="mt-4">{by("why").map((c) => <ClaimLine key={c.id} c={c} />)}</ul>
              <button type="button" onClick={() => { startDayOne(); window.location.assign("/"); }} className="mt-3 text-sm font-semibold text-sky-700 underline" data-testid="day-one">
                Try it as a new managing broker (day-one brokerage)
              </button>
            </div>
            <div>
              <h2 className="text-2xl font-bold">What we'd measure with you</h2>
              <p className="mt-2 text-sm text-slate-600">Targets to agree in a pilot. No number yet: we'd baseline them with you.</p>
              <ul className="mt-4 space-y-2">
                {by("measure").map((c, i) => (
                  <li key={c.id} className="flex flex-wrap items-center gap-2" data-claim={c.id}>
                    <span className={i === 0 ? "text-lg font-bold" : "font-semibold"}>{c.text}</span>
                    <Pill kind="target">{i === 0 ? "Lead measure · target" : "Target"}</Pill>
                  </li>
                ))}
              </ul>
              <p className="mt-4 text-sm">
                <button type="button" onClick={() => start("ledger")} className="inline-flex items-center gap-1 font-semibold text-sky-700 underline" data-testid="see-ledger-2">
                  Thirty minutes, one deal from the file to the books <ArrowRight className="size-4" />
                </button>
              </p>
            </div>
          </div>
        </section>
      </main>

      <footer className="mx-auto max-w-6xl px-4 py-8 text-sm text-white/70 md:px-8" data-testid="footer">
        Concept. Nothing on this page is one connected product you can buy today. See it opens this prototype; In development is not built here either. The demo runs on a fictional brokerage; simulated steps send nothing to any accounting system.
      </footer>
    </div>
  );
}
