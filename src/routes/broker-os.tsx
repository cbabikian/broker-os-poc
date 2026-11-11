/**
 * Phase 7: the corporate page (mock marketing page) from the locked D22 positioning. Every claim comes from
 * src/domain/claims.ts: it either starts the walk step that shows it, or carries "In development". Fictional demo
 * data; no customer names, quotes or numbers. Brand per D23: "Lone Wolf Broker OS" (marketing can change it).
 */
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Check, Play } from "lucide-react";
import { AUDIENCE, CLAIMS, LINE, SUBLINE, type Claim } from "@/domain/claims";
import { WALKS, replayTo, type WalkId } from "@/domain/walks";
import { useWalkNav } from "@/features/story/CoachBar";
import { getState } from "@/domain/store";
import { useStartWalk } from "@/features/story/CoachBar";
import { startDayOne } from "@/domain/actions";

export const Route = createFileRoute("/broker-os")({
  head: () => ({ meta: [{ title: "Lone Wolf Broker OS" }] }),
  component: CorporatePage,
});

const PILLARS: Array<{ id: WalkId; section: Claim["section"]; name: string; head: string }> = [
  { id: "pay", section: "pay", name: "Pay", head: "Every agent paid right" },
  { id: "rules", section: "rules", name: "Rules", head: "Your policies, enforced by the system" },
  { id: "people", section: "people", name: "People", head: "Set people up once" },
];

function InDev() {
  return <span className="ml-2 whitespace-nowrap rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900" data-claim-label="in-development">In development</span>;
}

function ClaimLine({ c }: { c: Claim }) {
  const go = useWalkNav();
  // Opens the walk at the step that shows this claim (replayed from the seed, so Back still works step by step).
  const jump = (id: WalkId, n: number) => { replayTo(id, n); const w = WALKS.find((x) => x.id === id)!; go(w.steps[n - 1]!.nav(getState().data)); };
  return (
    <li className="flex items-start gap-2 py-1 text-[15px]" data-claim={c.id}>
      {c.inDevelopment ? <span className="mt-2 size-2 shrink-0 rounded-full border border-amber-500" aria-hidden /> : <Check className="mt-1 size-4 shrink-0 text-emerald-600" />}
      <span className="min-w-0">
        {c.text}
        {c.inDevelopment && <InDev />}
        {c.walk && (
          <button type="button" onClick={() => jump(c.walk!.id, c.walk!.step)} title={`Opens step ${c.walk.step} of the ${WALKS.find((w) => w.id === c.walk!.id)!.pillar} walk (resets the demo data)`}
            className="ml-2 text-[12px] font-semibold text-sky-700 underline-offset-2 hover:underline" data-claim-step={`${c.walk.id}:${c.walk.step}`}>
            See it ▸
          </button>
        )}
      </span>
    </li>
  );
}

function FlowLink({ c }: { c: Claim }) {
  const go = useWalkNav();
  return (
    <button type="button" className="ml-2 text-[12px] font-semibold text-sky-700 hover:underline" data-claim-step={`${c.walk!.id}:${c.walk!.step}`}
      onClick={() => { replayTo(c.walk!.id, c.walk!.step); go(WALKS.find((w) => w.id === c.walk!.id)!.steps[c.walk!.step - 1]!.nav(getState().data)); }}>See it ▸</button>
  );
}

function CorporatePage() {
  const start = useStartWalk();
  const by = (s: Claim["section"]) => CLAIMS.filter((c) => c.section === s);
  return (
    <div className="min-h-screen bg-[#0f1e2e] text-white">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-5 md:px-8">
        <span className="text-lg font-bold tracking-tight">Lone Wolf <span className="text-sky-300">Broker OS</span></span>
        <Link to="/" className="rounded-full border border-white/30 px-4 py-1.5 text-sm font-semibold hover:bg-white/10">Open the demo</Link>
      </header>

      <section className="mx-auto max-w-6xl px-4 pb-14 pt-8 md:px-8">
        <h1 className="max-w-3xl text-4xl font-bold leading-tight tracking-tight md:text-6xl" data-testid="hero-line">{LINE}</h1>
        <p className="mt-5 max-w-2xl text-lg text-white/80">{SUBLINE}</p>
        <p className="mt-4 max-w-2xl text-base font-semibold text-sky-200" data-testid="audience">{AUDIENCE}</p>
        <div className="mt-7 flex flex-wrap gap-3">
          {PILLARS.map((p) => (
            <button key={p.id} type="button" onClick={() => start(p.id)} className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-[#0f1e2e] hover:bg-sky-100" data-testid={`see-${p.id}`}>
              <Play className="size-4" /> See {p.name}
            </button>
          ))}
        </div>
        <p className="mt-3 text-xs text-white/60">See it starts a guided walk in the demo and resets the demo data first.</p>
      </section>

      <main className="bg-white text-[#0f1e2e]">
        <section className="mx-auto max-w-6xl px-4 py-14 md:px-8">
          <h2 className="text-2xl font-bold">The system pays agents. People do everything else.</h2>
          <ul className="mt-5 grid gap-x-10 md:grid-cols-2">{by("pain").map((c) => <ClaimLine key={c.id} c={c} />)}</ul>
        </section>

        <section className="bg-slate-50">
          <div className="mx-auto grid max-w-6xl gap-5 px-4 py-14 md:grid-cols-3 md:px-8">
            {PILLARS.map((p, i) => (
              <div key={p.id} className="flex flex-col rounded-2xl border border-slate-200 bg-white p-6" data-testid={`pillar-${p.id}`}>
                <p className="text-xs font-bold uppercase tracking-wider text-sky-700">{i + 1} · {p.name}</p>
                <h3 className="mt-1 text-xl font-bold">{p.head}</h3>
                <ul className="mt-3 flex-1">{by(p.section).map((c) => <ClaimLine key={c.id} c={c} />)}</ul>
                <button type="button" onClick={() => start(p.id)} className="mt-4 inline-flex items-center justify-center gap-2 rounded-full bg-[#0f1e2e] px-4 py-2 text-sm font-semibold text-white" data-testid={`see-it-${p.id}`}>
                  <Play className="size-4" /> See it: {WALKS.find((w) => w.id === p.id)!.title.toLowerCase()}
                </button>
              </div>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-14 md:px-8">
          <h2 className="text-2xl font-bold">The flow your agents already know</h2>
          <ol className="mt-5 flex flex-col gap-3 md:flex-row md:items-center">
            {by("flow").map((c, i) => (
              <li key={c.id} className="flex items-center gap-3" data-claim={c.id}>
                <span className="rounded-xl border border-slate-200 px-4 py-3 font-semibold">{i + 1}. {c.text}
                  {c.walk && <FlowLink c={c} />}</span>
                {i < 2 && <ArrowRight className="hidden size-5 text-slate-400 md:block" />}
              </li>
            ))}
          </ol>
          <p className="mt-6 text-[15px]">And reporting that answers the question: {by("reporting").map((c) => <span key={c.id} data-claim={c.id}>{c.text.toLowerCase()}<InDev /></span>)}</p>
        </section>

        <section className="bg-slate-50">
          <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 md:grid-cols-2 md:px-8">
            <div>
              <h2 className="text-2xl font-bold">Why move</h2>
              <ul className="mt-4">{by("why").map((c) => <ClaimLine key={c.id} c={c} />)}</ul>
              <button type="button" onClick={() => { startDayOne(); window.location.assign("/"); }} className="mt-3 text-sm font-semibold text-sky-700 underline" data-testid="day-one">
                Try it as a new managing broker (day-one brokerage)
              </button>
            </div>
            <div>
              <h2 className="text-2xl font-bold">What we'll measure with you</h2>
              <p className="mt-2 text-sm text-slate-600">Targets to agree in a pilot. No number yet: we'll baseline them with you.</p>
              <ul className="mt-4 space-y-2">
                {by("measure").map((c, i) => (
                  <li key={c.id} className="flex items-center gap-2" data-claim={c.id}>
                    <span className={i === 0 ? "text-lg font-bold" : "font-semibold"}>{c.text}</span>
                    <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-semibold" data-claim-label="target">{i === 0 ? "Lead measure · target" : "Target"}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      </main>

      <footer className="mx-auto max-w-6xl px-4 py-8 text-sm text-white/70 md:px-8" data-testid="footer">
        Concept. Capabilities marked In development are not available. The demo runs on a fictional brokerage.
      </footer>
    </div>
  );
}
