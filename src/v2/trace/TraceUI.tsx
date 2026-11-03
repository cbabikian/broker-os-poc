import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { FileSearch, Scale } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { Chip, type Tone } from "@/v2/components/kit";
import { setTraceMode } from "@/v2/domain/actions";
import { useSession } from "@/v2/domain/store";
import { cn } from "@/lib/utils";
import { CAPABILITIES } from "./capabilities.gen";
import { CRITIC_BY_FEATURE } from "./critic";
import { featureById, SOURCES } from "./features";
import type { BuildClass, EvidenceStatus, FeatureTrace } from "./types";

export const STATUS_TONE: Record<EvidenceStatus, Tone> = {
  grounded: "ok",
  partial: "warn",
  hypothesis: "muted",
  contradicted: "urgent",
};
export const STATUS_LABEL: Record<EvidenceStatus, string> = {
  grounded: "Grounded",
  partial: "Partial",
  hypothesis: "Hypothesis",
  contradicted: "Contradicted",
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
        "hidden cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold md:flex",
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
  if (!trace || !f) return null;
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
              to="/v2/trace"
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
      </div>
      <p className="text-muted-foreground">{f.why}</p>

      <Section title="Evidence for">
        <CitationList items={f.evidence} />
      </Section>
      {f.against && f.against.length > 0 && (
        <Section title="Evidence against or nuance">
          <CitationList items={f.against} />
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
          </p>
        </li>
      ))}
    </ul>
  );
}
