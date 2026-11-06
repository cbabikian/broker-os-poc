/**
 * 4a (B): checklist and template import, with a mapping view (New in 4a).
 *
 * The broker uploads a checklist or template export (CSV in the POC, demo data only). Each row is mapped
 * into the checklist model: a document requirement (RuleItem) or a step (ChecklistItem), with a phase, a
 * level and the deal kinds it applies to. Rows the importer is sure about are "mapped"; rows missing a phase,
 * level or kind are "needs review" (the admin fixes them here); rows that match nothing are "unmapped".
 * A go-live readiness score per office says how much of the office's setup would carry over.
 *
 * Sources: TransactionDesk, zipForms and Workspace exports are recognised by their headers. A generic CSV
 * (title, phase, level, kind) lets a brokerage come from a competitor: that path is a design choice (Dan,
 * 2026-11-06) with no customer evidence yet.
 *
 * Risk (4a brief): the evidence is Workspace-shaped while most migrating brokerages are on TD and zipForms,
 * and TD checklists are 75% unique items. The header mappings below are assumptions to validate on real
 * TD / zipForms exports from 2–3 brokerages.
 */
import { TX_STATE_DEFAULTS } from "./rules.tx";
import type { AppData, ChecklistItem, Phase, RuleItem, RuleLevel, Side, TxType } from "./types";

export type ImportSource = "td" | "zipforms" | "workspace" | "generic";
export type ImportKind = "document" | "step";
export type MappingStatus = "mapped" | "needs_review" | "unmapped";

export const SOURCE_LABEL: Record<ImportSource, string> = {
  td: "TransactionDesk",
  zipforms: "zipForms",
  workspace: "Workspace",
  generic: "Generic CSV (competitor)",
};

/** One row of the export, normalised. Raw values are kept so the admin can see what was read. */
export interface ImportRow {
  n: number;
  title: string;
  rawPhase?: string;
  rawLevel?: string;
  rawKind?: string;
  rawType?: string;
  rawSide?: string;
  rawOffice?: string;
  /** Form or document id/name from the export, when the row is a document requirement. */
  form?: string;
}

export interface ImportMapping {
  n: number;
  status: MappingStatus;
  kind?: ImportKind;
  phase?: Phase;
  level?: RuleLevel;
  txType?: TxType | "any";
  side?: Side | "any";
  /** An existing state default or Summit rule this row is the same as (no new item needed). */
  matchesRuleId?: string;
  /** An existing Summit step this row is the same as (no new item needed). */
  matchesStepId?: string;
  /** 0–1: how sure the mapping is. */
  confidence: number;
  /** What the admin still has to decide, or why it is unmapped. */
  reason: string;
}

export interface ChecklistImport {
  id: string;
  source: ImportSource;
  fileName: string;
  officeId: string | "all";
  by: string;
  at: string;
  rows: ImportRow[];
  mappings: ImportMapping[];
  /** Set when the admin applied the mapped rows to the checklist model. */
  appliedAt?: string;
  appliedCount?: number;
}

// ---------- CSV ----------

/** Minimal CSV parser: quoted fields, commas, CRLF. Returns rows of cells. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (q) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') q = false;
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      if (row.some((c) => c.trim() !== "")) rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim() !== "")) rows.push(row);
  return rows;
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Header signatures per source. Assumed from the Pendo feature lists and the rules profile; validate on real exports. */
const SIGNATURES: Record<Exclude<ImportSource, "generic">, string[]> = {
  td: ["checklist name", "item", "form", "transaction type", "mandatory"],
  zipforms: ["checklist", "document", "status", "stage", "required"],
  workspace: ["profilename", "phase", "documenttitle", "requirement", "exemptible"],
};

export function detectSource(headers: string[]): ImportSource {
  const h = headers.map(norm);
  let best: ImportSource = "generic";
  let bestHits = 0;
  for (const [src, sig] of Object.entries(SIGNATURES) as [Exclude<ImportSource, "generic">, string[]][]) {
    const hits = sig.filter((s) => h.some((x) => x === s || x.includes(s))).length;
    if (hits > bestHits && hits >= 3) {
      best = src;
      bestHits = hits;
    }
  }
  return best;
}

/** Column roles per source: which header carries which field. */
const COLUMNS: Record<ImportSource, Partial<Record<keyof ImportRow, string[]>>> = {
  td: {
    title: ["item", "item name", "checklist item"],
    rawPhase: ["section", "stage", "phase"],
    rawLevel: ["mandatory", "required"],
    rawKind: ["item type", "type"],
    rawType: ["transaction type"],
    rawSide: ["side", "representation"],
    form: ["form", "form name"],
    rawOffice: ["office"],
  },
  zipforms: {
    title: ["document", "document name", "checklist item"],
    rawPhase: ["stage", "status"],
    rawLevel: ["required"],
    rawKind: ["kind", "item type"],
    rawType: ["transaction type", "checklist"],
    rawSide: ["side"],
    form: ["library form", "form"],
    rawOffice: ["office"],
  },
  workspace: {
    title: ["documenttitle", "document title"],
    rawPhase: ["phase"],
    rawLevel: ["requirement"],
    rawKind: ["category"],
    rawType: ["type"],
    rawSide: ["side"],
    form: ["documenttype"],
    rawOffice: ["profilename", "sitetag"],
  },
  generic: {
    title: ["title", "item", "name", "document"],
    rawPhase: ["phase", "stage", "section"],
    rawLevel: ["level", "required", "requirement", "mandatory"],
    rawKind: ["kind", "type of item"],
    rawType: ["transaction type", "deal type", "type"],
    rawSide: ["side"],
    form: ["form"],
    rawOffice: ["office"],
  },
};

export function parseImport(text: string, sourceHint?: ImportSource): { source: ImportSource; rows: ImportRow[] } {
  const cells = parseCsv(text);
  if (cells.length < 2) return { source: sourceHint ?? "generic", rows: [] };
  const headers = cells[0]!.map((h) => h.trim());
  const source = sourceHint ?? detectSource(headers);
  const cols = COLUMNS[source];
  const idx = (names: string[] | undefined) => {
    if (!names) return -1;
    const h = headers.map(norm);
    for (const n of names) {
      const i = h.findIndex((x) => x === norm(n));
      if (i >= 0) return i;
    }
    for (const n of names) {
      const i = h.findIndex((x) => x.includes(norm(n)));
      if (i >= 0) return i;
    }
    return -1;
  };
  const col = Object.fromEntries(Object.entries(cols).map(([k, v]) => [k, idx(v)])) as Record<keyof ImportRow, number>;
  const rows: ImportRow[] = [];
  cells.slice(1).forEach((c, i) => {
    const get = (k: keyof ImportRow) => (col[k] >= 0 ? (c[col[k]] ?? "").trim() : "");
    const title = get("title") || c[0]?.trim() || "";
    if (!title) return;
    const r: ImportRow = { n: i + 1, title };
    for (const k of ["rawPhase", "rawLevel", "rawKind", "rawType", "rawSide", "rawOffice", "form"] as const) {
      const v = get(k);
      if (v) r[k] = v;
    }
    rows.push(r);
  });
  return { source, rows };
}

// ---------- mapping ----------

const PHASES: Array<[RegExp, Phase]> = [
  [/^(pre[- ]?listing|listing|intake|start|new|setup|prospect)/i, "start"],
  [/^(under contract|contract|pending|executed|offer|firm)/i, "contract"],
  [/^(pre[- ]?closing|preclosing|closing|confirmation|submit|funding)/i, "pre_closing"],
  [/^(post[- ]?closing|postclosing|closed|filed|archive)/i, "post_closing"],
];
const LEVELS: Array<[RegExp, RuleLevel]> = [
  [/^(mandatory|required|req|yes|y|true|1|must)/i, "required"],
  [/^(suggested|recommended|rec|should)/i, "recommended"],
  [/^(optional|opt|no|n|false|0|if applicable|as needed)/i, "optional"],
];
const KIND_STEP = /^(task|step|to[- ]?do|action|reminder|note)/i;
const KIND_DOC = /^(document|form|collateral|contract|addendum|amendment|funding|disclosure|signing)/i;
const STEP_WORDS = /\b(order|book|schedule|call|email|tell|notify|confirm|remind|send|update|post|market|deliver|drop|verify|check)\b/i;
const TYPES: Array<[RegExp, TxType | "any"]> = [
  [/lease|rental|tenant|landlord/i, "lease"],
  [/sale|purchase|listing|buyer|seller|residential|res/i, "sale"],
  [/all|any|both|\*/i, "any"],
];
const SIDES: Array<[RegExp, Side | "any"]> = [
  [/buyer|purchas|selling agent/i, "buyer"],
  [/seller|listing|list/i, "seller"],
  [/tenant/i, "tenant"],
  [/landlord|lessor/i, "landlord"],
  [/all|any|both|\*/i, "any"],
];
const match = <T,>(table: Array<[RegExp, T]>, v?: string): T | undefined => {
  if (!v) return undefined;
  const t = v.trim();
  for (const [re, out] of table) if (re.test(t)) return out;
  return undefined;
};

const tokens = (s: string) => new Set(norm(s).split(" ").filter((t) => t.length > 2));
const jaccard = (a: Set<string>, b: Set<string>) => {
  let inter = 0;
  for (const t of a) if (b.has(t)) inter++;
  const union = a.size + b.size - inter;
  return union ? inter / union : 0;
};

/** Best existing document rule for a title: exact normalised match, or a strong token overlap. */
function matchRule(title: string, rules: RuleItem[]): { rule: RuleItem; score: number } | undefined {
  const n = norm(title);
  const t = tokens(title);
  let best: { rule: RuleItem; score: number } | undefined;
  for (const r of rules) {
    const rn = norm(r.title);
    const score = rn === n ? 1 : rn.includes(n) || n.includes(rn) ? 0.85 : jaccard(t, tokens(r.title));
    if (!best || score > best.score) best = { rule: r, score };
  }
  return best && best.score >= 0.5 ? best : undefined;
}

export function mapRows(rows: ImportRow[], data: AppData): ImportMapping[] {
  const rules = [...TX_STATE_DEFAULTS, ...data.brokerageRules.filter((r) => r.source !== "agent")];
  const steps = data.brokerChecklist.filter((i) => i.source !== "agent");
  return rows.map((row): ImportMapping => {
    const phase = match(PHASES, row.rawPhase);
    const level = match(LEVELS, row.rawLevel);
    const txType = match(TYPES, row.rawType) ?? match(TYPES, row.rawOffice);
    const side = match(SIDES, row.rawSide) ?? match(SIDES, row.rawType);
    const kindHint = row.rawKind
      ? KIND_STEP.test(row.rawKind)
        ? "step"
        : KIND_DOC.test(row.rawKind)
          ? "document"
          : undefined
      : undefined;
    const kind: ImportKind | undefined =
      kindHint ?? (row.form ? "document" : STEP_WORDS.test(row.title) ? "step" : undefined);

    const ruleHit = kind !== "step" ? matchRule(row.title, rules) : undefined;
    const stepHit = kind !== "document" ? steps.find((s) => norm(s.title) === norm(row.title)) : undefined;
    const missing: string[] = [];
    if (!kind) missing.push("document or step?");
    if (!phase) missing.push(row.rawPhase ? `phase "${row.rawPhase}"` : "phase");
    if (!level) missing.push(row.rawLevel ? `level "${row.rawLevel}"` : "level");

    if (ruleHit && ruleHit.score >= 0.85) {
      return {
        n: row.n,
        status: "mapped",
        kind: "document",
        phase: phase ?? (ruleHit.rule.phase === "termination" ? "post_closing" : ruleHit.rule.phase),
        level: level ?? ruleHit.rule.level,
        txType: txType ?? ruleHit.rule.txType,
        side: side ?? ruleHit.rule.side,
        matchesRuleId: ruleHit.rule.id,
        confidence: ruleHit.score,
        reason: ruleHit.rule.source === "state" ? "Same as a Texas default already in Broker OS" : "Same as an existing Summit requirement",
      };
    }
    if (stepHit) {
      return {
        n: row.n,
        status: "mapped",
        kind: "step",
        phase: phase ?? stepHit.phase,
        level: level ?? (stepHit.required ? "required" : "recommended"),
        txType: txType ?? stepHit.txType,
        side: side ?? stepHit.side,
        matchesStepId: stepHit.id,
        confidence: 0.9,
        reason: "Same as an existing Summit step",
      };
    }
    if (kind && phase && level) {
      const conf = ruleHit ? 0.75 : 0.7;
      return {
        n: row.n,
        status: "mapped",
        kind,
        phase,
        level,
        txType: txType ?? "any",
        side: side ?? "any",
        ...(ruleHit ? { matchesRuleId: ruleHit.rule.id } : {}),
        confidence: conf,
        reason: ruleHit
          ? `Close to "${ruleHit.rule.title}"; imported as a new ${kind} unless you merge it`
          : `New ${kind} for ${txType ?? "any"} / ${side ?? "any"}`,
      };
    }
    if (kind || phase || level || ruleHit) {
      return {
        n: row.n,
        status: "needs_review",
        ...(kind ? { kind } : {}),
        ...(phase ? { phase } : {}),
        ...(level ? { level } : {}),
        txType: txType ?? "any",
        side: side ?? "any",
        ...(ruleHit ? { matchesRuleId: ruleHit.rule.id } : {}),
        confidence: 0.4,
        reason: `Decide: ${missing.join(", ")}${ruleHit ? ` (looks like "${ruleHit.rule.title}")` : ""}`,
      };
    }
    return { n: row.n, status: "unmapped", txType: "any", side: "any", confidence: 0, reason: "No phase, level, kind or known form: not a checklist item we recognise" };
  });
}

/** What the admin resolves on a needs-review row. Mapped once kind, phase and level are all set. */
export function resolveMapping(m: ImportMapping, fix: Partial<Pick<ImportMapping, "kind" | "phase" | "level" | "txType" | "side">>): ImportMapping {
  const next: ImportMapping = { ...m, ...fix };
  if (next.kind && next.phase && next.level) {
    next.status = "mapped";
    next.confidence = Math.max(next.confidence, 0.6);
    next.reason = "Resolved by the admin";
  }
  return next;
}

// ---------- readiness ----------

export interface Readiness {
  officeId: string;
  total: number;
  mapped: number;
  needsReview: number;
  unmapped: number;
  /** 0–100: mapped count 1, needs review ½, unmapped 0. */
  score: number;
  /** Go-live ready: at least 90% and no unmapped required item. */
  ready: boolean;
  applied: number;
}

/** Go-live readiness per office from every import that names that office (or all offices). */
export function readinessByOffice(data: AppData): Readiness[] {
  return data.offices.map((o) => {
    const imports = (data.imports ?? []).filter((i) => i.officeId === "all" || i.officeId === o.id);
    const ms = imports.flatMap((i) => i.mappings);
    const mapped = ms.filter((m) => m.status === "mapped").length;
    const needsReview = ms.filter((m) => m.status === "needs_review").length;
    const unmapped = ms.filter((m) => m.status === "unmapped").length;
    const total = ms.length;
    const score = total ? Math.round(((mapped + needsReview / 2) / total) * 100) : 0;
    const unmappedRequired = imports.some((i) =>
      i.mappings.some((m) => m.status === "unmapped" && /^(mandatory|required|yes|y|true)/i.test(i.rows.find((r) => r.n === m.n)?.rawLevel ?? "")),
    );
    return {
      officeId: o.id,
      total,
      mapped,
      needsReview,
      unmapped,
      score,
      ready: total > 0 && score >= 90 && !unmappedRequired,
      applied: imports.reduce((n, i) => n + (i.appliedCount ?? 0), 0),
    };
  });
}

/** Build the new checklist model items for an import's mapped rows (rows that match an existing rule add nothing). */
export function itemsToCreate(imp: ChecklistImport): { rules: Array<Omit<RuleItem, "id">>; steps: Array<Omit<ChecklistItem, "id">> } {
  const rules: Array<Omit<RuleItem, "id">> = [];
  const steps: Array<Omit<ChecklistItem, "id">> = [];
  for (const m of imp.mappings) {
    if (m.status !== "mapped" || !m.kind || !m.phase || !m.level) continue;
    if ((m.matchesRuleId && m.confidence >= 0.85) || m.matchesStepId) continue; // already in Broker OS
    const row = imp.rows.find((r) => r.n === m.n);
    if (!row) continue;
    const office = imp.officeId === "all" ? {} : { officeId: imp.officeId };
    if (m.kind === "document") {
      const combos: Array<[TxType, Side]> =
        m.txType === "any" || !m.txType
          ? m.side === "any" || !m.side
            ? [["sale", "buyer"], ["sale", "seller"]]
            : [["sale", m.side]]
          : m.side === "any" || !m.side
            ? m.txType === "lease"
              ? [["lease", "tenant"], ["lease", "landlord"]]
              : [["sale", "buyer"], ["sale", "seller"]]
            : [[m.txType, m.side]];
      for (const [txType, side] of combos)
        rules.push({
          title: row.title,
          txType,
          side,
          phase: m.phase,
          level: m.level,
          docType: row.form ? "Contract" : "Collateral",
          exemptible: m.level !== "required",
          source: imp.officeId === "all" ? "brokerage" : "office",
          ...office,
        });
    } else
      steps.push({
        title: row.title,
        phase: m.phase,
        txType: m.txType ?? "any",
        side: m.side ?? "any",
        required: m.level === "required",
        level: m.level,
        source: imp.officeId === "all" ? "brokerage" : "office",
        ...office,
      });
  }
  return { rules, steps };
}
