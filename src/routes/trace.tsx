import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ChevronDown, FileSearch } from "lucide-react";
import { FoundationShell } from "@/components/foundation/FoundationShell";
import { Card, Chip, PageHeader, Segmented, Stat } from "@/components/kit";
import { cn } from "@/lib/utils";
import { CAPABILITIES, TRACE_GENERATED } from "@/trace/capabilities.gen";
import { CRITIC_BY_FEATURE, CRITIC_RUNS } from "@/trace/critic";
import { FEATURES } from "@/trace/features";
import { CLASS_LABEL, CLASS_TONE, FeatureDetail, STATUS_LABEL, STATUS_TONE } from "@/trace/TraceUI";
import type { BuildClass, EvidenceStatus } from "@/trace/types";
import { LearningView } from "@/trace/LearningView";
import {
  isHypothesis,
  phaseOf,
  tracedIn4a,
  tracedIn4b,
  tracedIn4c,
  tracedIn5,
  tracedIn6,
  tracedUnderRules,
} from "@/trace/phases";

const SIGNAL_TONE: Record<string, "ok" | "urgent" | "warn" | "muted"> = {
  "win driver": "ok",
  "loss driver": "urgent",
  mixed: "warn",
};

export const Route = createFileRoute("/trace")({
  validateSearch: (s: Record<string, unknown>): { tab?: string } =>
    s["tab"] ? { tab: String(s["tab"]) } : {},
  head: () => ({ meta: [{ title: "Evidence trace | Broker OS POC" }] }),
  component: TracePage,
});

type Filter = "all" | EvidenceStatus;

function TracePage() {
  const search = Route.useSearch();
  const [view, setView] = useState<"features" | "learning">(
    search.tab === "learning" ? "learning" : "features",
  );
  const [phase, setPhase] = useState<
    "all" | "1" | "2" | "3" | "4a" | "new4a" | "lab" | "4b" | "4c" | "5" | "6"
  >("all");
  const [filter, setFilter] = useState<Filter>("all");
  const [open, setOpen] = useState<string | null>(null);
  const rows = useMemo(
    () =>
      FEATURES.filter(
        (f) =>
          (filter === "all" || f.status === filter) &&
          (phase === "all" ||
            (phase === "4a"
              ? tracedIn4a(f)
              : phase === "new4a"
                ? Boolean(f.newIn4a)
                : phase === "lab"
                  ? isHypothesis(f)
                  : phase === "4b"
                    ? tracedIn4b(f)
                    : phase === "5"
                      ? tracedIn5(f)
                      : phase === "6"
                      ? tracedIn6(f)
                      : phase === "4c"
                      ? tracedIn4c(f)
                      : String(phaseOf(f)) === phase)),
      ),
    [filter, phase],
  );
  const count = (s: EvidenceStatus) => FEATURES.filter((f) => f.status === s).length;
  const deps = FEATURES.flatMap((f) => f.build);
  const depCount = (c: BuildClass) => deps.filter((d) => d.cls === c).length;
  const used = new Set(FEATURES.flatMap((f) => f.capabilities));
  const caps = CAPABILITIES.filter((c) => used.has(c.id)).sort((a, b) => a.strength - b.strength);
  const critic = Object.values(CRITIC_BY_FEATURE).flat();
  const judged = FEATURES.flatMap((f) => [...f.evidence, ...(f.against ?? [])]).filter(
    (c) => c.judge,
  );
  const reads = FEATURES.filter((f) => tracedUnderRules(f) || isHypothesis(f)).flatMap(
    (f) => f.retrieval ?? [],
  );
  const proven = reads.filter((r) => r.order !== "unknown").length;

  return (
    <FoundationShell>
      <PageHeader
        eyebrow="Prototype · phase 5 (onboarding) · Nov 9"
        icon={FileSearch}
        title="Evidence trace"
        subtitle="Every feature in this prototype, the evidence and decisions behind it, what it would take to build, and what the AI critic said. Turn on Evidence tags from the flask in the top bar to see them on the screens themselves."
      />
      <div className="mb-4">
        <Segmented
          value={view}
          onChange={setView}
          options={[
            { value: "features", label: "Features" },
            { value: "learning", label: "How it learned" },
          ]}
        />
      </div>
      {view === "learning" ? (
        <LearningView />
      ) : (
        <>
          <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat
              label="Features traced"
              value={FEATURES.length}
              hint={`${count("grounded")} grounded · ${count("partial")} partial · ${count("hypothesis")} hypothesis · ${count("design choice")} design choice`}
            />
            <Stat
              label="Dependencies"
              value={deps.length}
              hint={`${depCount("reuse")} reuse · ${depCount("extend")} extend · ${depCount("build")} build · ${depCount("unknown")} unknown`}
            />
            <Stat
              label="Critic findings"
              value={critic.length}
              hint={`${critic.filter((c) => c.state === "fixed").length} fixed · ${critic.filter((c) => c.state === "open").length} open`}
              tone={
                critic.some((c) => c.state === "open" && c.sev === "blocker") ? "urgent" : "default"
              }
            />
            <Stat
              label="Judged citations (4a)"
              value={judged.length}
              hint={`${judged.filter((c) => c.judge!.relevance >= 2).length} on-card · ${judged.filter((c) => c.judge!.direction === "supports").length} supporting · ${judged.filter((c) => c.judge!.faithful === "Y").length} faithful · ${proven}/${reads.length} source files logged before the decision`}
            />
          </div>

          <div className="mb-3 flex flex-wrap items-center gap-2">
            <Segmented
              value={filter}
              onChange={setFilter}
              options={[
                { value: "all", label: "All", count: FEATURES.length },
                { value: "grounded", label: "Grounded", count: count("grounded") },
                { value: "partial", label: "Partial", count: count("partial") },
                { value: "hypothesis", label: "Hypothesis", count: count("hypothesis") },
                { value: "design choice", label: "Design choice", count: count("design choice") },
              ]}
            />
            <Segmented
              value={phase}
              onChange={setPhase}
              options={[
                { value: "all", label: "Every phase" },
                { value: "1", label: "Phase 1" },
                { value: "2", label: "Phase 2" },
                { value: "3", label: "Phase 3" },
                { value: "4a", label: "Traced in 4a", count: FEATURES.filter(tracedIn4a).length },
                {
                  value: "new4a",
                  label: "New in 4a",
                  count: FEATURES.filter((f) => f.newIn4a).length,
                },
                {
                  value: "lab",
                  label: "Hypotheses (lab)",
                  count: FEATURES.filter(isHypothesis).length,
                },
                { value: "4b", label: "New in 4b (AI)", count: FEATURES.filter(tracedIn4b).length },
                {
                  value: "4c",
                  label: "New in 4c (AI reads)",
                  count: FEATURES.filter(tracedIn4c).length,
                },
                { value: "5", label: "Phase 5 (onboarding)", count: FEATURES.filter(tracedIn5).length },
                { value: "6", label: "Phase 6 (access)", count: FEATURES.filter(tracedIn6).length },
              ]}
            />
          </div>

          <Card pad={false}>
            <ul className="divide-y divide-border">
              {rows.map((f) => {
                const isOpen = open === f.id;
                const cr = CRITIC_BY_FEATURE[f.id] ?? [];
                return (
                  <li key={f.id}>
                    <button
                      type="button"
                      onClick={() => setOpen(isOpen ? null : f.id)}
                      aria-expanded={isOpen}
                      className="flex w-full flex-wrap items-center gap-2 px-4 py-3 text-left hover:bg-secondary/40"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block font-medium">{f.title}</span>
                        <span className="block text-xs text-muted-foreground">
                          {f.area} · {f.route}
                        </span>
                      </span>
                      <Chip tone={phaseOf(f) >= 3 ? "brand" : "muted"}>P{phaseOf(f)}</Chip>
                      {f.newIn4a && <Chip tone="brand">New in 4a</Chip>}
                      {f.newIn4b && <Chip tone="brand">New in 4b</Chip>}
                      {f.designChoice && <Chip tone="info">Design choice</Chip>}
                      {f.proposed && <Chip tone="warn">Proposed</Chip>}
                      {f.hypothesis && <Chip tone="brand">Lab hypothesis</Chip>}
                      <Chip tone={STATUS_TONE[f.status]}>{STATUS_LABEL[f.status]}</Chip>
                      {f.decisions.map((d) => (
                        <Chip key={d} tone="info">
                          {d}
                        </Chip>
                      ))}
                      {Array.from(new Set(f.build.map((b) => b.cls))).map((c) => (
                        <Chip key={c} tone={CLASS_TONE[c]}>
                          {CLASS_LABEL[c]}
                        </Chip>
                      ))}
                      {cr.some((c) => c.state === "open") && <Chip tone="urgent">Critic open</Chip>}
                      <ChevronDown
                        className={cn(
                          "size-4 text-muted-foreground transition-transform",
                          isOpen && "rotate-180",
                        )}
                      />
                    </button>
                    {isOpen && (
                      <div className="border-t border-border bg-secondary/20 px-4 py-4">
                        <FeatureDetail f={f} />
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </Card>

          <Card title="Capability evidence strength" className="mt-4" pad={false}>
            <table className="w-full text-sm">
              <thead className="border-b border-border text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-4 py-2">Capability</th>
                  <th className="px-4 py-2">Lone Wolf today</th>
                  <th className="px-4 py-2">Strength</th>
                  <th className="px-4 py-2">Gong calls</th>
                  <th className="px-4 py-2">Won deals</th>
                  <th className="px-4 py-2">Lost deals</th>
                  <th className="px-4 py-2">Win/loss signal</th>
                  <th
                    className="px-4 py-2"
                    title="Onboarding cancellation escalations that mention it (of 444)"
                  >
                    Cancellations
                  </th>
                  <th className="px-4 py-2">Competitors</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {caps.map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-2">
                      <code className="text-xs">{c.id}</code>
                      <span className="block text-xs text-muted-foreground">{c.description}</span>
                    </td>
                    <td className="px-4 py-2">
                      {c.status}{" "}
                      <span className="text-xs text-muted-foreground">({c.confidence})</span>
                    </td>
                    <td className="px-4 py-2">
                      <div className="flex items-center gap-2">
                        <div
                          className="h-2 w-20 overflow-hidden rounded-full bg-secondary"
                          role="progressbar"
                          aria-valuenow={c.strength}
                          aria-valuemin={0}
                          aria-valuemax={100}
                        >
                          <div
                            className={cn(
                              "h-full",
                              c.strength >= 75
                                ? "bg-ok"
                                : c.strength >= 50
                                  ? "bg-warn"
                                  : "bg-urgent",
                            )}
                            style={{ width: `${c.strength}%` }}
                          />
                        </div>
                        <span className="tabular-nums">{c.strength}</span>
                      </div>
                    </td>
                    <td className="px-4 py-2 tabular-nums">{c.gongCalls}</td>
                    <td className="px-4 py-2 tabular-nums">{c.wonDeals}</td>
                    <td className="px-4 py-2 tabular-nums">{c.lostDeals}</td>
                    <td className="px-4 py-2">
                      <Chip tone={SIGNAL_TONE[c.winSignal] ?? "muted"}>
                        {c.winSignal}
                        {c.winShare !== null ? ` · ${Math.round(c.winShare * 100)}% won` : ""}
                      </Chip>
                    </td>
                    <td className="px-4 py-2 tabular-nums">{c.cancelRows}</td>
                    <td className="px-4 py-2 tabular-nums">{c.competitors}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
          <p className="mt-3 text-xs text-muted-foreground">
            Capability data generated {TRACE_GENERATED.slice(0, 10)} from the intelligence layer's
            trace (intelligence/competitive/trace.json). Strength scores how well our own evidence
            supports what we claim, not the feature. Critic runs:{" "}
            {CRITIC_RUNS.map((r) => `${r.date} (${r.scope})`).join(", ")}. Customer material is
            cited by call and timestamp, never copied.
          </p>
        </>
      )}
    </FoundationShell>
  );
}
