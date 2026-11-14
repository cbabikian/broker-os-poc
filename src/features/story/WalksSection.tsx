/** Phase 7 (run 8: four walks, the one-deal walk first; run 9 C: plus two short walks split out of Rules and People): the guided walks first on /scenarios, plus the day-one brokerage start for the setup checklist. */
import { useNavigate } from "@tanstack/react-router";
import { Play, Sparkles } from "lucide-react";
import { Btn, Card, Chip } from "@/components/kit";
import { startDayOne } from "@/domain/actions";
import { LINE } from "@/domain/claims";
import { WALKS } from "@/domain/walks";
import { TraceTag } from "@/trace/TraceUI";
import { useStartWalk } from "./CoachBar";

export function WalksSection() {
  const start = useStartWalk();
  const navigate = useNavigate();
  return (
    <section className="mb-8" data-testid="guided-walks">
      <div className="mb-1 flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-semibold">Guided walks: {LINE}</h2>
        <TraceTag id="guided-walks" />
      </div>
      <p className="mb-3 text-sm text-muted-foreground">Press play: a coach bar takes you step by step, switching persona and page. Starting a walk resets the demo data.</p>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {WALKS.map((w) => (
          <Card key={w.id} title={w.title} action={<Chip tone="brand">{w.short ? `${w.pillar} · short walk` : w.pillar}</Chip>}>
            <p className="text-sm text-muted-foreground" data-walk={w.id}>{w.promise} · {w.steps.length} steps</p>
            {w.measure && <p className="text-xs text-muted-foreground">Measure (a target, not measured here): {w.measure}.</p>}
            <ol className="mt-2 list-decimal space-y-0.5 pl-5 text-xs">
              {w.steps.map((s) => <li key={s.id}>{s.title}</li>)}
            </ol>
            <div className="mt-3"><Btn size="sm" onClick={() => start(w.id)}><Play className="size-3.5" /> Play</Btn></div>
          </Card>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
        <Btn size="sm" variant="outline" onClick={() => { startDayOne(); void navigate({ to: "/" }); }}>
          <Sparkles className="size-3.5" /> Day-one brokerage: set up as a new managing broker
        </Btn>
        <TraceTag id="setup-checklist" />
      </div>
    </section>
  );
}
