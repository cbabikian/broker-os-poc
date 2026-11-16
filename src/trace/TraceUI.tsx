import { usePolished } from "@/lib/polish";
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { FileSearch, Scale } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { Chip, type Tone } from "@/components/kit";
import { setTraceMode } from "@/domain/actions";
import { useSession } from "@/domain/store";
import { cn } from "@/lib/utils";
import { CAPABILITIES } from "./capabilities.gen";
import { CRITIC_BY_FEATURE } from "./critic";
import { featureById, SOURCES } from "./features";
import { kindOf } from "./relevance";
import type { BuildClass, EvidenceStatus, FeatureTrace } from "./types";

export const STATUS_TONE: Record<EvidenceStatus, Tone> = {
  grounded: "ok",
  partial: "warn",
  hypothesis: "muted",
  contradicted: "urgent",
  "design choice": "info",
};
export const STATUS_LABEL: Record<EvidenceStatus, string> = {
  grounded: "Grounded",
  partial: "Partial",
  hypothesis: "Hypothesis",
  contradicted: "Contradicted",
  "design choice": "Design choice",
};
export const CLASS_TONE: Record<BuildClass, Tone> = {
  reuse: "ok",
  extend: "info",
  build: "brand",
  unknown: "warn",
};
export const CLASS_LABEL: Record<BuildClass, string> = {
  reuse: "Reuse",
  extend: "Extend",
  build: "Build new",
  unknown: "Unknown",
};

/** Evidence-mode switch for the top bar. */
export function TraceToggle() {
  const { trace } = useSession();
  return (
    <label
      className={cn(
        "flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold",
        trace ? "border-info/50 bg-info-soft text-info" : "border-border text-muted-foreground",
      )}
      title="Show the evidence behind each feature"
    >
      <FileSearch className="size-3.5" /> Evidence
      <Switch checked={Boolean(trace)} onCheckedChange={setTraceMode} className="scale-75" />
    </label>
  );
}

/** Inline evidence tag next to a traced feature. Only visible in evidence mode. */
export function TraceTag({ id, className }: { id: string; className?: string }) {
  const { trace } = useSession();
  const [open, setOpen] = useState(false);
  const f = featureById(id);
  const polished = usePolished();
  if (!trace || !f || polished) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        data-testid={`trace-${id}`}
        className={cn(
          "inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-dashed border-info/60 bg-info-soft px-2 py-0.5 text-[11px] font-semibold text-info hover:border-info",
          className,
        )}
        title={`Evidence: ${f.title}`}
      >
        <FileSearch className="size-3" /> Evidence · {STATUS_LABEL[f.status]}
      </button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
          <SheetHeader>
            <SheetTitle>{f.title}</SheetTitle>
          </SheetHeader>
          <div className="mt-4">
            <FeatureDetail f={f} />
            <Link
              to="/trace"
              className="mt-4 inline-flex text-sm font-medium text-primary hover:underline"
            >
              Open the full trace
            </Link>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}

export function FeatureDetail({ f }: { f: FeatureTrace }) {
  const caps = CAPABILITIES.filter((c) => f.capabilities.includes(c.id));
  const critic = CRITIC_BY_FEATURE[f.id] ?? [];
  return (
    <div className="space-y-4 text-sm">
      <div className="flex flex-wrap items-center gap-1.5">
        <Chip tone={STATUS_TONE[f.status]}>Need: {STATUS_LABEL[f.status]}</Chip>
        <Chip tone={f.area === "Broker OS" ? "brand" : "muted"}>{f.area}</Chip>
        {f.decisions.map((d) => (
          <Chip key={d} tone="info">
            {d}
          </Chip>
        ))}
        {f.newIn4a && <Chip tone="brand">New in 4a</Chip>}
        {f.newIn4b && <Chip tone="brand">New in 4b</Chip>}
        {f.simulated && <Chip tone="warn">Simulated AI</Chip>}
        {f.traceRun === "4a" && !f.newIn4a && <Chip>Rebuilt in 4a</Chip>}
        {f.designChoice && <Chip tone="info">Design choice</Chip>}
        {f.proposed && <Chip tone="warn">Proposed</Chip>}
        {f.hypothesis && <Chip tone="brand">Hypothesis · lab {f.hypothesis.run}</Chip>}
      </div>
      <p className="text-muted-foreground">{f.why}</p>
      {f.hypothesis && (
        <div className="rounded-xl border border-primary/40 bg-accent/40 px-3 py-2 text-xs space-y-1">
          <p>
            <span className="font-medium">Hypothesis.</span> Nobody asked for this feature; the evidence shows the problem. It needs a customer call before it ships.
          </p>
          <p><span className="font-medium">Evidenced problem:</span> {f.hypothesis.problem}</p>
          <p><span className="font-medium">Mechanism:</span> {f.hypothesis.mechanism}</p>
          <p><span className="font-medium">Validation question (non-leading):</span> “{f.hypothesis.validationQuestion}”</p>
          <p><span className="font-medium">Who to ask:</span> {f.hypothesis.segment}</p>
        </div>
      )}
      {f.designChoice && (
        <p className="rounded-xl border border-info/40 bg-info-soft px-3 py-2 text-xs">
          <span className="font-medium">Design choice.</span> Built small, labelled as a design choice: {f.designChoice}.
        </p>
      )}
      {f.proposed && (
        <p className="rounded-xl border border-warn/40 bg-warn-soft px-3 py-2 text-xs">
          <span className="font-medium">Proposed.</span> {f.proposed}
        </p>
      )}
      {f.simulated && (
        <p className="rounded-xl border border-warn/40 bg-warn-soft px-3 py-2 text-xs">
          <span className="font-medium">Simulated AI.</span> {f.simulated}
        </p>
      )}
      {f.deepens && f.deepens.length > 0 && (
        <p className="text-xs text-muted-foreground">Deepens: {f.deepens.join(", ")}.</p>
      )}

      {f.statusChange && (
        <p className="rounded-xl border border-border px-3 py-2 text-xs">
          <span className="font-medium">
            Status set by the relevance rules: {STATUS_LABEL[f.statusChange.from]} → {STATUS_LABEL[f.statusChange.to]}.
          </span>{" "}
          <span className="text-muted-foreground">{f.statusChange.reason}</span>
        </p>
      )}

      {f.card && (
        <Section title="Question card">
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
            <dt className="text-muted-foreground">User / job</dt>
            <dd>{f.card.userJob}</dd>
            <dt className="text-muted-foreground">Product</dt>
            <dd>{f.card.product}</dd>
            <dt className="text-muted-foreground">Segment</dt>
            <dd>{f.card.segment}</dd>
            <dt className="text-muted-foreground">Decision</dt>
            <dd>{f.card.decision}</dd>
            <dt className="text-muted-foreground">Claim type</dt>
            <dd>{f.card.claimType}</dd>
            <dt className="text-muted-foreground">Would change our mind</dt>
            <dd>{f.card.wouldChangeMind}</dd>
          </dl>
        </Section>
      )}

      <Section title="Evidence for">
        <CitationList items={f.evidence} />
      </Section>
      {f.against && f.against.length > 0 && (
        <Section title="Evidence against or nuance">
          <CitationList items={f.against} />
        </Section>
      )}

      {f.retrieval && f.retrieval.length > 0 && (
        <Section title="Retrieval log">
          <ul className="space-y-1 text-xs">
            {f.retrieval.map((r, i) => (
              <li key={i} className="flex flex-wrap items-baseline gap-1.5">
                <Chip tone={r.order === "unknown" ? "muted" : "ok"}>read {r.order}</Chip>
                <Chip>{r.role}</Chip>
                <span>
                  {SOURCES[r.source].label}
                  {r.loc ? ` · ${r.loc}` : ""}
                </span>
                {r.proof && <span className="basis-full text-muted-foreground">Proof: {r.proof}</span>}
              </li>
            ))}
          </ul>
        </Section>
      )}

      {f.build.length > 0 && (
        <Section title="Capability check">
          <ul className="space-y-1.5">
            {f.build.map((b) => (
              <li key={b.need} className="flex gap-2">
                <Chip tone={CLASS_TONE[b.cls]} className="mt-0.5">
                  {CLASS_LABEL[b.cls]}
                </Chip>
                <span>
                  <span className="font-medium">{b.need}.</span>{" "}
                  <span className="text-muted-foreground">{b.evidence}</span>
                </span>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {caps.length > 0 && (
        <Section title="Capability trace (intelligence layer)">
          <ul className="space-y-1.5">
            {caps.map((c) => (
              <li key={c.id} className="rounded-xl border border-border p-2.5">
                <div className="flex items-center gap-2">
                  <code className="text-xs">{c.id}</code>
                  <Chip>{c.status}</Chip>
                  <span className="ml-auto flex items-center gap-1 text-xs text-muted-foreground">
                    <Scale className="size-3" /> evidence strength{" "}
                    <b className="text-foreground">{c.strength}</b>/100
                  </span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {c.description}. {c.gongCalls} Gong calls · {c.wonDeals} won / {c.lostDeals} lost
                  deals ({c.winSignal}) · {c.competitors} competitors claim it
                  {c.flags.length ? ` · flags: ${c.flags.join(", ")}` : ""}
                </p>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {critic.length > 0 && (
        <Section title="AI critic">
          <ul className="space-y-1.5">
            {critic.map((c) => (
              <li key={c.id} className="flex gap-2">
                <Chip tone={c.state === "fixed" ? "ok" : c.state === "open" ? "urgent" : "muted"}>
                  {c.id} · {c.state}
                </Chip>
                <span className="text-muted-foreground">{c.text}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {f.sinceP3 && (
        <Section title="Since phase 3 (4a rebuild)">
          <p className="text-muted-foreground">{f.sinceP3}</p>
        </Section>
      )}
      <Section title="Since the first pass">
        <p className="text-muted-foreground">{f.sinceV1}</p>
      </Section>
      {f.validate && (
        <Section title="Still to validate">
          <p className="text-muted-foreground">{f.validate}</p>
        </Section>
      )}
      <p className="text-[11px] text-muted-foreground">
        Where to see it: <span className="font-medium">{f.route}</span>
      </p>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
        {title}
      </p>
      {children}
    </div>
  );
}

function CitationList({ items }: { items: FeatureTrace["evidence"] }) {
  return (
    <ul className="space-y-1.5">
      {items.map((c, i) => (
        <li key={i} className="rounded-xl bg-secondary/60 px-3 py-2">
          <p>{c.shows}</p>
          <p className="mt-0.5 text-[11px] text-muted-foreground" title={SOURCES[c.source].file}>
            {SOURCES[c.source].label}
            {c.loc ? ` · ${c.loc}` : ""}
            {` · ${kindOf(c.source, c.kind)}`}
            {c.claimType ? ` · ${c.claimType}` : ""}
          </p>
          {c.judge && (
            <p className="mt-1 flex flex-wrap gap-1" title={`Citation judge run ${c.judge.run}, row ${c.judge.id}: blind relevance 0–3 and direction (pass 1), paraphrase faithful and material sufficient (pass 2)`}>
              <Chip tone={c.judge.relevance >= 2 ? "ok" : "warn"}>relevance {c.judge.relevance}</Chip>
              <Chip tone={c.judge.direction === "supports" ? "ok" : c.judge.direction === "contradicts" ? "urgent" : "muted"}>{c.judge.direction}</Chip>
              <Chip tone={c.judge.faithful === "Y" ? "ok" : "urgent"}>faithful {c.judge.faithful}</Chip>
              <Chip tone={c.judge.sufficient === "Y" ? "ok" : "urgent"}>sufficient {c.judge.sufficient}</Chip>
            </p>
          )}
        </li>
      ))}
    </ul>
  );
}
