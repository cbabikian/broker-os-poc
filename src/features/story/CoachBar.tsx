/**
 * Phase 7: the guided walk's coach bar (design choice). Step n of m, what to notice, Next / Back / Exit / Reset.
 * Each step opens its page as its persona; the viewer can do the step's action on the page, or press Next and the
 * walk does it with the same permission-checked action. Rendered once in the root, so it follows every page.
 */
import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, Check, LogOut, RotateCcw } from "lucide-react";
import * as W from "@/domain/walks";
import { personOf } from "@/domain/format";
import { getState, useData, useSession } from "@/domain/store";

export function useWalkNav() {
  const navigate = useNavigate();
  return (nav: W.Nav | null) => {
    if (!nav) return;
    void navigate({ to: nav.to, ...(nav.params ? { params: nav.params } : {}), ...(nav.search ? { search: nav.search } : {}), ...(nav.hash ? { hash: nav.hash } : {}) } as never);
    // Bring the step's record into view above the coach bar.
    if (nav.hash) setTimeout(() => document.querySelector(`[data-walk-anchor="${nav.hash}"], #${CSS.escape(nav.hash!)}`)?.scrollIntoView({ block: "center", behavior: "smooth" }), 400);
  };
}
const navNow = () => { const c = W.current(); return c ? c.step.nav(getState().data) : null; };

export function CoachBar() {
  const session = useSession();
  const data = useData();
  const go = useWalkNav();
  const navigate = useNavigate();
  const [stuck, setStuck] = useState(false);
  if (!session.walk) return null;
  const c = W.current();
  if (!c) return null;
  const { walk, n, step } = c;
  const m = walk.steps.length;
  const done = step.act ? step.act.done(data) : true;
  const who = step.persona(data);
  const onNext = () => {
    const r = W.next();
    if (r === "stuck") return setStuck(true);
    setStuck(false);
    if (r === "finished") void navigate({ to: "/broker-os" } as never);
    else go(navNow());
  };
  return (
    <div data-testid="coach-bar" role="region" aria-label="Guided walk"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface/95 px-4 py-3 shadow-[0_-8px_24px_rgba(0,0,0,0.12)] backdrop-blur">
      <div className="mx-auto flex max-w-5xl flex-col gap-2 md:flex-row md:items-center md:gap-4">
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-brand">
            {walk.pillar}{walk.short ? " · short walk" : ""} · {walk.title} · <span data-testid="coach-step">step {n} of {m}</span>
            {who ? <span className="ml-2 normal-case tracking-normal text-muted-foreground">as {personOf(data, who)?.name ?? who}</span> : <span className="ml-2 normal-case tracking-normal text-muted-foreground">signed out</span>}
          </p>
          <p className="text-sm font-semibold">{step.title}</p>
          <p className="text-sm text-muted-foreground" data-testid="coach-notice">{step.notice}</p>
          {step.act && (
            <p className="mt-1 text-xs">
              {done ? (
                <span className="text-emerald-700"><Check className="mr-1 inline size-3" />Done on this page.</span>
              ) : (
                <>On this page: <b>{step.act.label}</b>. Or press Next and the walk does it.</>
              )}
            </p>
          )}
          {stuck && (
            <p className="mt-1 text-xs text-red-700" data-testid="coach-stuck">
              This step can't run from the current state (something changed off-script).{" "}
              <button type="button" className="font-semibold underline" onClick={() => { W.restoreStep(); setStuck(false); go(navNow()); }}>Restore this step</button>
            </p>
          )}
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <button type="button" data-testid="coach-back" disabled={n <= 1} onClick={() => { W.back(); setStuck(false); go(navNow()); }}
            className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-1.5 text-sm font-semibold disabled:opacity-40">
            <ArrowLeft className="size-3.5" /> Back
          </button>
          <button type="button" data-testid="coach-next" onClick={onNext}
            className="inline-flex items-center gap-1 rounded-full bg-primary px-4 py-1.5 text-sm font-semibold text-primary-foreground">
            {n >= m ? "Finish" : "Next"} <ArrowRight className="size-3.5" />
          </button>
          <button type="button" data-testid="coach-reset" onClick={() => { W.resetWalk(); setStuck(false); go(navNow()); }}
            className="inline-flex items-center gap-1 rounded-full px-2 py-1.5 text-xs font-semibold text-muted-foreground hover:bg-secondary">
            <RotateCcw className="size-3.5" /> Reset
          </button>
          <button type="button" data-testid="coach-exit" onClick={() => { W.exitWalk(); setStuck(false); }}
            className="inline-flex items-center gap-1 rounded-full px-2 py-1.5 text-xs font-semibold text-muted-foreground hover:bg-secondary">
            <LogOut className="size-3.5" /> Exit
          </button>
        </div>
      </div>
    </div>
  );
}

/** Start a walk from anywhere (corporate page, /scenarios): resets the demo data, then opens step 1. */
export function useStartWalk() {
  const go = useWalkNav();
  return (id: W.WalkId) => { W.startWalk(id); go(navNow()); };
}
