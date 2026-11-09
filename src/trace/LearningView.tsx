import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, BookOpenCheck, Lightbulb } from "lucide-react";
import { Card, Chip } from "@/components/kit";
import { cn } from "@/lib/utils";
import { CRITIC_BY_FEATURE } from "./critic";
import { featureById } from "./features";
import { EVOLUTION, featuresByPhase, PHASES_SUMMARY } from "./phases";
import { STATUS_LABEL, STATUS_TONE } from "./TraceUI";
import type { FeatureTrace, PocPhase } from "./types";

const criticFor = (prefixes: string[]) => {
  const all = Object.values(CRITIC_BY_FEATURE).flat();
  const hit = all.filter((c) => prefixes.some((p) => c.id.startsWith(p) && /^[A-Z]\d/.test(c.id)));
  return {
    found: hit.length,
    fixed: hit.filter((c) => c.state === "fixed").length,
    accepted: hit.filter((c) => c.state === "accepted").length,
    open: hit.filter((c) => c.state === "open").length,
  };
};

/** "How it learned": the exec view of the loop, one column per phase, then the same scenarios. */
export function LearningView() {
  const byPhase = featuresByPhase();
  return (
    <div className="space-y-6">
      <p className="max-w-3xl text-sm text-muted-foreground">
        Each phase adds evidence, the prototype changes to match it, an independent AI critic checks
        the result, and every correction changes how the next phase reads evidence. Phase 1 is still
        running at /v1, phase 2 at /v2, phase 3 at /v3 (all frozen with their own demo data); phase
        4a is this app. Use the Phase switch in the demo panel (the flask in the top bar) to compare
        any screen.
      </p>
      <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-4">
        {PHASES_SUMMARY.map((p) => {
          const c = criticFor(p.critic.prefixes);
          const feats = byPhase[p.phase];
          return (
            <Card key={p.phase} className="flex flex-col">
              <div className="mb-2 flex items-center gap-2">
                <Chip tone={p.phase === 4 ? "brand" : "muted"}>
                  Phase {p.phase === 4 ? "4a" : p.phase}
                </Chip>
                <span className="text-xs text-muted-foreground">{p.date}</span>
                {p.route && (
                  <Link
                    to={p.route as "/v1"}
                    className="ml-auto text-xs font-medium text-primary hover:underline"
                  >
                    Open
                  </Link>
                )}
              </div>
              <p className="font-semibold">{p.name}</p>
              <Section title="Evidence in">
                <ul className="list-disc space-y-0.5 pl-4">
                  {p.evidenceIn.map((e) => (
                    <li key={e}>{e}</li>
                  ))}
                </ul>
                {p.sources !== undefined && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {p.sources} documents in the evidence index
                  </p>
                )}
              </Section>
              <Section title={`Features first shown (${feats.length})`}>
                <FeatureChips feats={feats} />
              </Section>
              <Section title="Decisions">
                <p>{p.decisions.join(" · ")}</p>
              </Section>
              <Section title="Independent critic">
                <p>
                  {p.critic.runs}:{" "}
                  {c.found ? (
                    <>
                      <b>{c.found}</b> findings linked to features · {c.fixed} fixed · {c.accepted}{" "}
                      accepted · {c.open} open
                    </>
                  ) : (
                    "run pending"
                  )}
                </p>
              </Section>
              <Section title="What it learned">
                <ul className="space-y-1">
                  {p.lessons.map((l) => (
                    <li key={l} className="flex gap-1.5">
                      <Lightbulb className="mt-0.5 size-3.5 shrink-0 text-warn" />
                      <span>{l}</span>
                    </li>
                  ))}
                </ul>
              </Section>
            </Card>
          );
        })}
      </div>

      <div>
        <div className="mb-3 flex items-center gap-2">
          <BookOpenCheck className="size-5 text-primary" />
          <h2 className="text-lg font-semibold">The same scenarios, phase by phase</h2>
        </div>
        <div className="space-y-3">
          {EVOLUTION.map((s) => (
            <Card key={s.id}>
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <p className="font-semibold">{s.title}</p>
                <span className="text-xs text-muted-foreground">{s.who}</span>
                <span className="ml-auto flex items-center gap-2 text-xs">
                  {s.v1Route && (
                    <Link
                      to={s.v1Route as "/v1"}
                      className="font-medium text-muted-foreground hover:underline"
                    >
                      Run phase 1
                    </Link>
                  )}
                  {s.v2Route && (
                    <Link
                      to={s.v2Route as "/v2"}
                      className="font-medium text-muted-foreground hover:underline"
                    >
                      Run phase 2
                    </Link>
                  )}
                  <Link to={s.route as "/"} className="font-medium text-primary hover:underline">
                    Run phase 3
                  </Link>
                </span>
              </div>
              <div className="grid gap-2 md:grid-cols-[1fr_auto_1fr_auto_1fr]">
                {([1, 2, 3] as PocPhase[]).map((ph, i) => (
                  <Step key={ph} phase={ph} text={s[`p${ph}` as "p1"]} last={i === 2} />
                ))}
              </div>
              <div className="mt-2 flex flex-wrap gap-1">
                {s.features.map((id) => {
                  const f = featureById(id);
                  return f ? (
                    <Chip key={id} tone={STATUS_TONE[f.status]}>
                      {id} · {STATUS_LABEL[f.status]}
                    </Chip>
                  ) : null;
                })}
              </div>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}

function Step({ phase, text, last }: { phase: PocPhase; text: string; last: boolean }) {
  return (
    <>
      <div
        className={`rounded-xl p-3 text-sm ${phase === 3 ? "bg-brand-soft/60" : "bg-secondary/60"}`}
      >
        <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          Phase {phase}
        </p>
        {text}
      </div>
      {!last && <ArrowRight className="hidden size-4 self-center text-muted-foreground md:block" />}
    </>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mt-4 text-sm">
      <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
        {title}
      </p>
      {children}
    </div>
  );
}

/** The feature list as one neutral list, status shown as a dot, with the long tail behind a toggle. */
function FeatureChips({ feats }: { feats: FeatureTrace[] }) {
  const [all, setAll] = useState(false);
  const shown = all ? feats : feats.slice(0, 5);
  const grounded = feats.filter((f) => f.status === "grounded").length;
  return (
    <div>
      <ul className="space-y-1">
        {shown.map((f) => (
          <li key={f.id} className="flex items-start gap-2 text-[13px]">
            <span
              aria-label={STATUS_LABEL[f.status]}
              title={STATUS_LABEL[f.status]}
              className={cn("mt-1.5 size-2 shrink-0 rounded-full", STATUS_DOT[f.status])}
            />
            <span className="min-w-0 truncate">{f.title}</span>
          </li>
        ))}
      </ul>
      <div className="mt-1.5 flex items-center gap-2 text-xs text-muted-foreground">
        <span>
          {grounded} of {feats.length} grounded
        </span>
        {feats.length > 5 && (
          <button
            type="button"
            onClick={() => setAll((v) => !v)}
            className="font-medium text-primary hover:underline"
          >
            {all ? "Show fewer" : `Show all ${feats.length}`}
          </button>
        )}
      </div>
    </div>
  );
}

const STATUS_DOT: Record<string, string> = {
  grounded: "bg-ok",
  partial: "bg-warn",
  hypothesis: "bg-brand",
  "design choice": "bg-info",
  contradicted: "bg-urgent",
};
