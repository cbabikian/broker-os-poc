/**
 * 4c shared pieces: the "recorded model output" label (never "simulated": the model ran once at build time and its
 * output is replayed; see src/fixtures/ai), the source line (page · lines · verbatim quote) every finding shows,
 * and the page-text viewer that highlights the lines a finding cites. No bounding boxes: the fixtures are text
 * with line positions, so the honest region is a line range (plan critic P3).
 */
import { aiHidden } from "@/domain/aiVisibility";
import { useEffect, useRef } from "react";
import { Quote, Sparkles } from "lucide-react";
import { Chip } from "@/components/kit";
import { AI_LABEL, pkgDocument, regionLines } from "@/fixtures/ai";
import type { AiRegion, DocFile } from "@/domain/types";
import { cn } from "@/lib/utils";

export function Ai4cTag({ className }: { className?: string }) {
  if (aiHidden()) return null;
  return (
    <span title="Recorded output of a fresh model session over the fictional documents, replayed from fixtures. A stand-in for form-recognition-service, not its output. Line numbers were aligned to the quoted text within two lines where the model's were off.">
      <Chip tone="brand" {...(className ? { className } : {})}>
        <Sparkles className="size-3" /> AI suggestion · recorded model output · stand-in for the
        service
        <span className="hidden text-brand/70 2xl:inline">
          · {AI_LABEL.replace("recorded model output · ", "")}
        </span>
      </Chip>
    </span>
  );
}

export function ConfidenceChip({ value }: { value: number }) {
  const pct = Math.round(value * 100);
  return (
    <span
      className={cn(
        "rounded-full px-1.5 py-0.5 text-[10px] font-medium",
        pct >= 85
          ? "bg-ok-soft text-ok"
          : pct >= 60
            ? "bg-warn-soft text-warn"
            : "bg-secondary text-muted-foreground",
      )}
      title="The model's own confidence in this reading"
    >
      {pct}% sure
    </span>
  );
}

/** Where a reading came from: document, page, lines and the exact text. Clicking focuses the viewer on it. */
export function SourceLine({
  pkgId,
  region,
  quote,
  onFocus,
  label,
}: {
  pkgId: string | undefined;
  region: AiRegion;
  quote: string | undefined;
  onFocus?: ((r: AiRegion) => void) | undefined;
  label?: string | undefined;
}) {
  const doc = pkgDocument(pkgId, region.documentId);
  const where = `${doc?.title ?? region.documentId} · p.${region.page} · l.${region.lineStart}${region.lineEnd !== region.lineStart ? `–${region.lineEnd}` : ""}`;
  return (
    <button
      type="button"
      onClick={onFocus ? () => onFocus(region) : undefined}
      className={cn(
        "group block w-full rounded-lg border border-border/70 bg-surface px-2.5 py-1.5 text-left text-xs",
        onFocus && "hover:border-brand/60 hover:bg-brand-soft/30",
      )}
      title={onFocus ? "Show these lines on the page" : undefined}
    >
      <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
        <Quote className="size-3" /> {label ? `${label} · ` : ""}
        {where}
      </span>
      {quote && (
        <span className="mt-0.5 block font-mono text-[11px] leading-snug text-foreground/90">
          “{quote}”
        </span>
      )}
    </button>
  );
}

/**
 * The page text of a fixture document with highlighted line ranges. The region the user last clicked scrolls into
 * view and is drawn stronger. This replaces 4b's grey-bar mock page for 4c files: the reviewer reads what the model
 * read.
 */
export function PkgDocViewer({
  pkgId,
  doc,
  highlights,
  focus,
}: {
  pkgId: string | undefined;
  doc: DocFile;
  highlights: AiRegion[];
  focus?: AiRegion | undefined;
}) {
  const pdoc = pkgDocument(pkgId, doc.pkgDocId);
  const focusRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    focusRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [focus?.documentId, focus?.page, focus?.lineStart]);
  if (!pdoc)
    return (
      <div className="mx-auto max-w-[640px] rounded-sm bg-white p-8 text-xs text-neutral-500 shadow-md">
        No page text for {doc.name}.
      </div>
    );
  const mine = highlights.filter((h) => h.documentId === pdoc.id);
  const isFocus = (page: number, line: number) =>
    focus?.documentId === pdoc.id &&
    focus.page === page &&
    line >= focus.lineStart &&
    line <= focus.lineEnd;
  const isHit = (page: number, line: number) =>
    mine.some((h) => h.page === page && line >= h.lineStart && line <= h.lineEnd);
  return (
    <div className="mx-auto max-w-[680px] space-y-6">
      {pdoc.pages.map((page) => (
        <div key={page.n} className="rounded-sm bg-white px-8 py-6 text-neutral-800 shadow-md">
          <div className="mb-3 text-[10px] text-neutral-400">
            <p className="font-semibold uppercase tracking-wider">
              {pdoc.title} · page {page.n} of {pdoc.pages.length}
            </p>
            <p>{doc.name}</p>
          </div>
          <ol className="space-y-px font-mono text-[11.5px] leading-[1.45]">
            {page.lines.map((line, i) => {
              const n = i + 1;
              const hit = isHit(page.n, n);
              const f = isFocus(page.n, n);
              return (
                <li key={n} className="flex gap-3">
                  <span className="w-6 shrink-0 select-none text-right text-[10px] text-neutral-300">
                    {n}
                  </span>
                  <div
                    ref={f && n === focus?.lineStart ? focusRef : undefined}
                    className={cn(
                      "min-w-0 flex-1 whitespace-pre-wrap rounded px-1 -mx-1",
                      hit && "bg-brand/10 ring-1 ring-brand/30",
                      f && "bg-brand/25 ring-2 ring-brand",
                    )}
                  >
                    {line || " "}
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      ))}
    </div>
  );
}

/** Lines for a region as plain text (for tooltips and tests). */
export const regionText = (pkgId: string | undefined, region: AiRegion) =>
  regionLines(pkgId, region)?.lines.join(" ") ?? "";
