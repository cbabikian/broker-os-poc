import { useRef, useState } from "react";
import { CheckCircle2, FileUp, Trash2, Upload } from "lucide-react";
import { BrokerOSTag, Btn, Card, Chip, EmptyState, Select, Stat } from "@/components/kit";
import { applyImport, discardImport, dismissImportRow, resolveImportRow, startImport } from "@/domain/actions";
import { officeOf, personOf, relDay } from "@/domain/format";
import { readinessByOffice, SOURCE_LABEL, type ChecklistImport, type ImportMapping, type ImportSource, type MappingStatus } from "@/domain/importer";
import { IMPORT_SAMPLES } from "@/domain/importSamples";
import { LEVEL_LABEL, PHASE_LABEL } from "@/domain/requirements";
import { useData } from "@/domain/store";
import type { Phase, RuleLevel } from "@/domain/types";
import { TraceTag } from "@/trace/TraceUI";
import { cn } from "@/lib/utils";

const STATUS_LABEL: Record<MappingStatus, string> = { mapped: "Mapped", needs_review: "Needs review", unmapped: "Unmapped" };
const STATUS_TONE: Record<MappingStatus, "ok" | "warn" | "urgent"> = { mapped: "ok", needs_review: "warn", unmapped: "urgent" };

/**
 * 4a (B): import a checklist or template export and see how it maps before anything changes.
 * Demo CSVs only. TD / zipForms / Workspace layouts are assumptions to validate on real exports.
 */
export function ImportView() {
  const data = useData();
  const imports = data.imports ?? [];
  const [officeId, setOfficeId] = useState<string>("all");
  const [source, setSource] = useState<ImportSource | "auto">("auto");
  const [open, setOpen] = useState<string | null>(imports.at(-1)?.id ?? null);
  const fileRef = useRef<HTMLInputElement>(null);
  const readiness = readinessByOffice(data);
  const current = imports.find((i) => i.id === open) ?? imports.at(-1);

  const start = (fileName: string, csv: string) => {
    const id = startImport(fileName, csv, officeId, source === "auto" ? undefined : source);
    if (id) setOpen(id);
  };

  return (
    <div className="space-y-4">
      <Card
        title="Bring your checklists and templates with you"
        action={
          <span className="flex items-center gap-1">
            <BrokerOSTag />
            <TraceTag id="checklist-import" />
          </span>
        }
      >
        <p className="mb-3 text-sm text-muted-foreground">
          Upload an export from TransactionDesk, zipForms or Workspace. Each row is mapped into Summit's
          requirements and steps and shown as mapped, needs review or unmapped before anything changes.
          A generic CSV (title, phase, level, kind) works for a brokerage coming from another vendor.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Select
            label="Office"
            value={officeId}
            onChange={setOfficeId}
            options={[{ value: "all", label: "All offices" }, ...data.offices.map((o) => ({ value: o.id, label: o.name }))]}
          />
          <Select
            label="Source"
            value={source}
            onChange={(v: ImportSource | "auto") => setSource(v)}
            options={[
              { value: "auto", label: "Detect from the file" },
              ...(Object.keys(SOURCE_LABEL) as ImportSource[]).map((s) => ({ value: s, label: SOURCE_LABEL[s] })),
            ]}
          />
          <input
            ref={fileRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            aria-label="Checklist export (CSV)"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              f.text().then((t) => start(f.name, t));
              e.target.value = "";
            }}
          />
          <Btn onClick={() => fileRef.current?.click()}>
            <FileUp className="size-4" /> Upload CSV
          </Btn>
          <span className="text-xs text-muted-foreground">or load a demo export:</span>
          {(Object.keys(IMPORT_SAMPLES) as ImportSource[]).map((s) => (
            <Btn key={s} size="sm" variant="outline" onClick={() => start(IMPORT_SAMPLES[s].fileName, IMPORT_SAMPLES[s].csv)}>
              {SOURCE_LABEL[s]}
            </Btn>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          The competitor path (generic CSV) is a design choice: there is no customer evidence for it yet.
          Everything here uses fictional Summit Realty demo data.
        </p>
      </Card>

      <div className="grid gap-3 sm:grid-cols-3">
        {readiness.map((r) => (
          <Stat
            key={r.officeId}
            label={`${officeOf(data, r.officeId)?.name} · go-live readiness`}
            value={r.total ? `${r.score}%` : "—"}
            tone={r.total ? (r.ready ? "ok" : r.score >= 60 ? "warn" : "urgent") : "default"}
            hint={
              r.total
                ? `${r.mapped} mapped · ${r.needsReview} to review · ${r.unmapped} unmapped${r.applied ? ` · ${r.applied} items applied` : ""}${r.ready ? " · ready" : ""}`
                : "No import yet for this office"
            }
          />
        ))}
      </div>

      {imports.length > 1 && (
        <div className="flex flex-wrap gap-1.5">
          {imports.map((i) => (
            <button
              key={i.id}
              type="button"
              onClick={() => setOpen(i.id)}
              className={cn(
                "rounded-full border px-3 py-1 text-xs",
                current?.id === i.id ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground",
              )}
            >
              {i.fileName}
              {i.appliedAt ? " · applied" : ""}
            </button>
          ))}
        </div>
      )}

      {current ? (
        <MappingView imp={current} />
      ) : (
        <Card>
          <EmptyState title="No import yet" body="Upload an export or load one of the demo files to see the mapping view." />
        </Card>
      )}
    </div>
  );
}

function MappingView({ imp }: { imp: ChecklistImport }) {
  const data = useData();
  const count = (s: MappingStatus) => imp.mappings.filter((m) => m.status === s).length;
  const total = imp.mappings.length;
  const pct = total ? Math.round(((count("mapped") + count("needs_review") / 2) / total) * 100) : 0;
  const groups: MappingStatus[] = ["needs_review", "unmapped", "mapped"];
  return (
    <Card
      title={`${imp.fileName} · ${SOURCE_LABEL[imp.source]} · ${imp.officeId === "all" ? "all offices" : officeOf(data, imp.officeId)?.name}`}
      pad={false}
      action={
        <span className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted-foreground">
            {personOf(data, imp.by)?.name} · {relDay(data.now, imp.at)}
          </span>
          {imp.appliedAt ? (
            <Chip tone="ok">
              <CheckCircle2 className="size-3" /> Applied · {imp.appliedCount} items added
            </Chip>
          ) : (
            <>
              <Btn size="sm" variant="ghost" onClick={() => discardImport(imp.id)}>
                <Trash2 className="size-3" /> Discard
              </Btn>
              <Btn size="sm" onClick={() => applyImport(imp.id)} disabled={count("mapped") === 0}>
                <Upload className="size-3" /> Apply {count("mapped")} mapped rows
              </Btn>
            </>
          )}
        </span>
      }
    >
      <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-3 text-sm">
        <span className="font-semibold">{pct}% ready</span>
        <Chip tone="ok">{count("mapped")} mapped</Chip>
        <Chip tone="warn">{count("needs_review")} needs review</Chip>
        <Chip tone="urgent">{count("unmapped")} unmapped</Chip>
        <span className="text-xs text-muted-foreground">
          Rows that are the same as a Texas default or an existing Summit item map without adding anything.
        </span>
      </div>
      {groups.map((g) => {
        const rows = imp.mappings.filter((m) => m.status === g);
        if (!rows.length) return null;
        return (
          <div key={g}>
            <p className="border-b border-border bg-secondary/40 px-4 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              {STATUS_LABEL[g]} · {rows.length}
            </p>
            <ul className="divide-y divide-border">
              {rows.map((m) => (
                <MappingRow key={m.n} imp={imp} m={m} />
              ))}
            </ul>
          </div>
        );
      })}
    </Card>
  );
}

function MappingRow({ imp, m }: { imp: ChecklistImport; m: ImportMapping }) {
  const row = imp.rows.find((r) => r.n === m.n)!;
  const editable = !imp.appliedAt && m.status !== "mapped";
  const raw = [row.rawPhase, row.rawLevel, row.rawKind, row.rawType, row.rawSide].filter(Boolean).join(" · ");
  return (
    <li className="flex flex-wrap items-center gap-2 px-4 py-2 text-sm">
      <Chip tone={STATUS_TONE[m.status]}>{STATUS_LABEL[m.status]}</Chip>
      <span className="min-w-0 flex-1">
        <span className="block">{row.title}</span>
        <span className="block text-xs text-muted-foreground">
          Row {m.n}
          {raw ? ` · ${raw}` : ""}
          {row.form ? ` · ${row.form}` : ""} — {m.reason}
        </span>
      </span>
      {m.kind && <Chip>{m.kind === "document" ? "Document" : "Step"}</Chip>}
      {m.phase && <Chip tone="muted">{PHASE_LABEL[m.phase]}</Chip>}
      {m.level && <Chip tone={m.level === "required" ? "info" : "muted"}>{LEVEL_LABEL[m.level]}</Chip>}
      {m.txType && m.side && (m.txType !== "any" || m.side !== "any") && (
        <Chip tone="muted">
          {m.txType} · {m.side}
        </Chip>
      )}
      {editable && (
        <span className="flex flex-wrap items-center gap-1">
          <select
            aria-label="Kind"
            value={m.kind ?? ""}
            onChange={(e) => e.target.value && resolveImportRow(imp.id, m.n, { kind: e.target.value as "document" | "step" })}
            className="h-7 rounded-full border border-border bg-surface px-2 text-xs"
          >
            <option value="">Kind…</option>
            <option value="document">Document</option>
            <option value="step">Step</option>
          </select>
          <select
            aria-label="Phase"
            value={m.phase ?? ""}
            onChange={(e) => e.target.value && resolveImportRow(imp.id, m.n, { phase: e.target.value as Phase })}
            className="h-7 rounded-full border border-border bg-surface px-2 text-xs"
          >
            <option value="">Phase…</option>
            {(["start", "contract", "pre_closing", "post_closing"] as Phase[]).map((p) => (
              <option key={p} value={p}>
                {PHASE_LABEL[p]}
              </option>
            ))}
          </select>
          <select
            aria-label="Level"
            value={m.level ?? ""}
            onChange={(e) => e.target.value && resolveImportRow(imp.id, m.n, { level: e.target.value as RuleLevel })}
            className="h-7 rounded-full border border-border bg-surface px-2 text-xs"
          >
            <option value="">Level…</option>
            {(["required", "recommended", "optional"] as RuleLevel[]).map((l) => (
              <option key={l} value={l}>
                {LEVEL_LABEL[l]}
              </option>
            ))}
          </select>
          <button
            type="button"
            aria-label={`Drop row ${m.n}`}
            onClick={() => dismissImportRow(imp.id, m.n)}
            className="text-muted-foreground hover:text-urgent"
            title="Not a checklist item: drop it"
          >
            <Trash2 className="size-4" />
          </button>
        </span>
      )}
    </li>
  );
}
