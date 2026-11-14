/**
 * 4c: AI that reads the file. Pure readers over the recorded model output (src/fixtures/ai) and the deal record.
 *
 * The model ran once, at build time, over the fictional packages; its output is replayed here. These functions
 * merge that output with what people have done (decisions on the record) and with what the deal would do if a
 * reading were confirmed (consequences, as predictions). Nothing here writes; actions.ts does, and only on a person's
 * click. Money is never computed here: H compares, it does not draft (plan critic P9).
 */
import { aiHidden } from "./aiVisibility";
import {
  AI_LABEL,
  PHASE_KEYS,
  packageById,
  quoteVerified,
  runE,
  runF,
  runG,
  runH,
  type RunCheck,
  type RunF,
  type RunFinding,
  type RunTerm,
} from "../fixtures/ai";
import { capStatus, splitForDeal } from "./cap";
import { withPricing } from "../lib/pricing";
import { computeRequirements } from "./requirements";
import { reviewDueDate } from "./lab";
import type {
  AiAnswer4c,
  AiCategory,
  AiDecision,
  AiFact,
  AppData,
  ConditionKey,
  DocFile,
  Person,
  RejectReason,
  Transaction,
} from "./types";

export { AI_LABEL };

export const isAiFile = (tx: Transaction) => !aiHidden() && Boolean(tx.aiPackageId && packageById(tx.aiPackageId));

/** The DocFile on the deal that shows a fixture document. */
export const docFileFor = (data: AppData, tx: Transaction, pkgDocId: string | undefined) =>
  data.documents.find((d) => d.txId === tx.id && d.pkgDocId === pkgDocId);

/** The 4b rejection vocabulary a finding maps to when a reviewer accepts it as a rejection. */
export function rejectReasonFor(category: AiCategory): RejectReason {
  switch (category) {
    case "missingSignature":
      return "missing_signature";
    case "missingInitials":
    case "unapprovedAlteration":
      return "missing_initials";
    case "wrongOutdatedForm":
      return "wrong_form";
    case "inconsistencyBetweenDocuments":
    case "propertyTransactionDetails":
    case "partyInformation":
      return "wrong_property";
    case "requiredFieldBlank":
    case "checkboxNotMarked":
    case "dateError":
      return "incomplete";
    default:
      return "other";
  }
}

export const TIER_LABEL: Record<number, string> = {
  0: "Regulatory",
  1: "Blocks closing or payout",
  2: "Fix before approval",
  3: "Should fix",
  4: "Cosmetic",
};

// ------------------------------------------------------------------ E · first look

export interface FirstLookItem extends RunFinding {
  decision?: AiDecision;
  /** The deal's own file for the document, when one exists (so a decision can act on it). */
  doc?: DocFile;
  blocks: boolean;
  /** What accepting acts on (critic X6): a defect in a document on file, a document that is absent, or the deal's typed record. */
  subject: "document" | "absent" | "record";
}

/** Critic X6: a finding about the deal record (typed answers disagree with the documents) or about an absent document is not a document defect. */
export function subjectOf(f: RunFinding): "document" | "absent" | "record" {
  const txt = `${f.title} ${f.detail}`;
  if (/deal record/i.test(txt)) return "record";
  if (f.level === "presence" && /not (in|attached|included|among)|absent|missing from the package|not in the package/i.test(txt)) return "absent";
  return "document";
}
export interface FirstLook {
  packageId: string;
  summary: string;
  findings: FirstLookItem[];
  checkedClean: string[];
  blocks: number;
  toCheck: number;
  open: number;
  byLevel: Record<string, FirstLookItem[]>;
}

/** F runs' execution findings, re-keyed per amendment so they never collide with E ids (critic X12). */
function executionFindings(pkgId: string): RunFinding[] {
  const pkg = packageById(pkgId);
  return (pkg?.deal.amendments ?? []).flatMap((am) =>
    (runF(pkgId, am)?.execution ?? []).map((f) => ({ ...f, id: `F:${am}:${f.id}`, level: "execution" as const, documentId: f.documentId || am })),
  );
}

/** E · the first-look report for a file: findings with page, lines and quote, merged with the reviewer's decisions. */
export function firstLook(data: AppData, tx: Transaction): FirstLook | undefined {
  const pkgId = tx.aiPackageId;
  const run = pkgId ? runE(pkgId) : undefined;
  if (!pkgId || !run) return undefined;
  const findings: FirstLookItem[] = [...run.findings, ...executionFindings(pkgId)]
    // Rule 9: a finding without a verifiable quote is not shown (the freezer enforced this; this is the render-time check).
    .filter((f) => quoteVerified(pkgId, f.region, f.quote))
    .map((f) => {
      const decision = tx.aiDecisions?.[`E:${f.id}`];
      const doc = docFileFor(data, tx, f.documentId);
      const cw = f.comparedWith && quoteVerified(pkgId, f.comparedWith, f.comparedWith.quote) ? f.comparedWith : null;
      return {
        ...f,
        comparedWith: cw,
        ...(decision ? { decision } : {}),
        ...(doc ? { doc } : {}),
        blocks: f.tier <= 2,
        subject: subjectOf(f),
      };
    })
    .sort((a, b) => a.tier - b.tier || a.id.localeCompare(b.id));
  const open = findings.filter((f) => !f.decision);
  const byLevel: Record<string, FirstLookItem[]> = {};
  for (const f of findings) (byLevel[f.level] ??= []).push(f);
  return {
    packageId: pkgId,
    summary: run.summary,
    findings,
    checkedClean: run.checkedClean,
    blocks: open.filter((f) => f.blocks).length,
    toCheck: open.filter((f) => !f.blocks).length,
    open: open.length,
    byLevel,
  };
}

// ------------------------------------------------------------------ F · amendment reading

export interface TermItem extends RunTerm {
  decision?: AiDecision;
  /** What confirming would do on this deal (a prediction; nothing happens until confirmed). */
  effect: string;
  /** Whether the POC has a field this term writes to (price, closingDate). Only these can be confirmed; the rest are noted (critic X3). */
  writes: boolean;
  /** A later amendment changes the same term: this one is history, not a to-do (critic X7). */
  supersededBy?: string;
}
export interface AmendmentReading {
  amendmentDocId: string;
  doc?: DocFile;
  terms: TermItem[];
  unchanged: RunF["unchanged"];
  notFound: string[];
  chain: RunF["chain"];
  execution: Array<RunFinding & { decision?: AiDecision }>;
  /** The model's predictions plus what the deal record itself says would move. */
  downstream: Array<{ effect: string; detail: string; from: "model" | "deal" }>;
  acknowledged?: AiDecision;
  open: number;
  pastFunding: boolean;
}

const fmtMoney = (n: number) => `$${n.toLocaleString("en-US")}`;
const toIsoDate = (s: string): string | undefined => {
  const m = /(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (m) return m[0];
  const months = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
  const n = /([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})/.exec(s);
  if (n && months.includes(n[1]!.toLowerCase()))
    return `${n[3]}-${String(months.indexOf(n[1]!.toLowerCase()) + 1).padStart(2, "0")}-${n[2]!.padStart(2, "0")}`;
  const u = /(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(s);
  if (u) return `${u[3]}-${u[1]!.padStart(2, "0")}-${u[2]!.padStart(2, "0")}`;
  return undefined;
};
const toMoney = (s: string): number | undefined => {
  const m = /\$?\s*([\d,]{4,})/.exec(s);
  return m ? Number(m[1]!.replace(/,/g, "")) : undefined;
};
export const termIsoDate = toIsoDate;
export const termMoney = toMoney;

/** F · one amendment, read whole: every changed term with its source, the chain, its own execution, and what moves. */
export function amendmentReading(data: AppData, tx: Transaction, amendmentDocId: string): AmendmentReading | undefined {
  const pkgId = tx.aiPackageId;
  const run = pkgId ? runF(pkgId, amendmentDocId) : undefined;
  if (!pkgId || !run) return undefined;
  const pastFunding = Boolean(tx.funding?.postedAt || tx.stages.find((s) => s.id === "funding")?.done);
  const amendIds = packageById(pkgId)?.deal.amendments ?? [];
  const later = amendIds.slice(amendIds.indexOf(amendmentDocId) + 1);
  const supersededBy = (term: string) => later.find((am) => runF(pkgId, am)?.terms.some((t) => t.term === term));
  const terms: TermItem[] = run.terms
    .filter((t) => quoteVerified(pkgId, t.region, t.quote))
    .map((t) => {
      const decision = tx.aiDecisions?.[`F:${amendmentDocId}:${t.term}`];
      let effect = "No field on the deal holds this term: it can be noted (read and understood), not confirmed into the record.";
      let writes = false;
      const sb = supersededBy(t.term);
      if (t.term === "closingDate") {
        const iso = toIsoDate(t.to);
        writes = true;
        const fromIso = toIsoDate(t.from) ?? tx.closingDate?.slice(0, 10) ?? "—";
        effect =
          iso && fromIso === iso
            ? `The file already holds ${iso}; confirming records the amendment as the source and changes no field.`
            : tx.locked
              ? `Change request to compliance: closing date ${fromIso} → ${iso ?? t.to} (the field is locked after submission).`
              : `Closing date ${fromIso} → ${iso ?? t.to}; the review due date and calendar follow.`;
      } else if (t.term === "price") {
        const n = toMoney(t.to);
        writes = true;
        effect =
          n && n === tx.price
            ? `The file already holds ${fmtMoney(n)}; confirming records the amendment as the source and changes no field.`
            : tx.locked
              ? `Change request to compliance: price ${fmtMoney(tx.price)} → ${n ? fmtMoney(n) : t.to} (locked field).`
              : `Price ${fmtMoney(tx.price)} → ${n ? fmtMoney(n) : t.to}; the payout request and CDA figures follow.`;
      } else if (t.term === "financingType") {
        effect = "Recorded when confirmed; the financing phase answer is re-read as a separate proposal for the agent (it is not changed here).";
      }
      if (sb) effect = `Superseded by ${sb.replace(/^pkg-[a-z0-9]+-/, "").replace(/-/g, " ")}: history, nothing to confirm.`;
      return { ...t, ...(decision ? { decision } : {}), effect, writes, ...(sb ? { supersededBy: sb } : {}) };
    });
  const execution = run.execution
    .filter((f) => quoteVerified(pkgId, f.region, f.quote))
    .map((f) => {
      const decision = tx.aiDecisions?.[`E:F:${amendmentDocId}:${f.id}`]; // same key the first look uses (critic X12)
      return { ...f, ...(decision ? { decision } : {}) };
    });
  const downstream: AmendmentReading["downstream"] = run.downstream.map((d) => ({ effect: d.effect, detail: d.detail, from: "model" as const }));
  const closing = terms.find((t) => t.term === "closingDate");
  if (closing) {
    const iso = toIsoDate(closing.to);
    const due = reviewDueDate({ ...tx, ...(iso ? { closingDate: iso } : {}) } as Transaction, data);
    if (due) downstream.push({ effect: "reviewDueDate", detail: `Review would be due ${due} (office review point) once the closing date is confirmed.`, from: "deal" });
    downstream.push({ effect: "notice", detail: "A critical date moved: title / lawyers' offices need a notice after confirmation (not sent automatically).", from: "deal" });
  }
  if (terms.some((t) => t.term === "price") && tx.funding)
    downstream.push({ effect: "cda", detail: `The payout request reads the file's price (${fmtMoney(tx.price)}); the payout check flags it until the file is updated.`, from: "deal" });
  if (terms.some((t) => t.term === "financingType"))
    downstream.push({ effect: "checklist", detail: "Financing answer re-read: the financing-conditional checklist items would switch off only after the agent confirms the new answer.", from: "deal" });
  const ack = tx.aiReadings?.[amendmentDocId];
  const doc = docFileFor(data, tx, amendmentDocId);
  return {
    amendmentDocId,
    ...(doc ? { doc } : {}),
    terms,
    // Critic X4: a quote with no region cannot be verified, so it is not shown; the term and note still are.
    unchanged: run.unchanged.map((u) => (u.region && quoteVerified(pkgId, u.region, u.quote) ? u : { term: u.term, ...(u.label ? { label: u.label } : {}), ...(u.note ? { note: u.note } : {}) })),
    notFound: run.notFound,
    chain: run.chain
      .filter((c) => quoteVerified(pkgId, c.region, c.quote))
      .map((c) => {
        if (c.comparedWith && !quoteVerified(pkgId, c.comparedWith, c.comparedWith.quote)) {
          const { comparedWith: _dropped, ...rest } = c;
          return rest;
        }
        return c;
      }),
    execution,
    downstream,
    ...(ack ? { acknowledged: ack } : {}),
    open: terms.filter((t) => !t.decision && !t.supersededBy).length,
    pastFunding,
  };
}

/** Every amendment on a 4c file, latest first. */
export function amendmentsOf(data: AppData, tx: Transaction): DocFile[] {
  const pkg = packageById(tx.aiPackageId);
  if (!pkg) return [];
  const ids = pkg.deal.amendments ?? [];
  return data.documents.filter((d) => d.txId === tx.id && d.pkgDocId && ids.includes(d.pkgDocId)).sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
}

// ------------------------------------------------------------------ G · phase answers

export interface AnswerItem extends AiAnswer4c {
  label: string;
  /** Checklist rules that would switch on / off if this answer were confirmed (strict Broker OS rules). */
  adds: string[];
  removes: string[];
  /** The current typed answer on the deal, for the agent to compare. */
  current: boolean | undefined;
}

export const PHASE_LABEL: Record<ConditionKey, string> = {
  financed: "Is the buyer financing the purchase?",
  sellerFinanced: "Is the seller financing any part?",
  shortSale: "Is this a short sale?",
  hoa: "Is the property in an owners' association?",
  pre1978: "Was the dwelling built before 1978?",
  floodZone: "Is the property in a flood zone?",
  waterDistrict: "Is it in a water / utility district (MUD)?",
  manufactured: "Is the dwelling a manufactured home?",
  land: "Is this unimproved land?",
  inHouse: "Is the other side also at Summit Realty?",
  coopBroker: "Is another brokerage on the other side?",
  closingExtended: "Has the closing been moved by amendment?",
  fellThrough: "Did the deal fall through?",
};

/** The answers the model proposed for this file (the fixture), before any person decided. */
export function proposedAnswers(tx: Transaction): AiAnswer4c[] {
  const pkgId = tx.aiPackageId;
  const run = pkgId ? runG(pkgId) : undefined;
  if (!pkgId || !run) return [];
  return PHASE_KEYS.map((key) => {
    const a = run.answers.find((x) => x.key === key);
    if (!a) return { key, state: "noEvidence" as const, value: null, sources: [], confidence: 0 };
    const sources = a.sources.filter((s) => quoteVerified(pkgId, s, s.quote));
    const state = a.state !== "noEvidence" && !sources.length ? ("noEvidence" as const) : a.state;
    return { key, state, value: state === "noEvidence" ? null : a.value, sources, confidence: a.confidence, ...(a.note ? { note: a.note } : {}) };
  });
}

/** G · the answers on the deal (what a person has decided layered over the model's reading), with consequences. */
export function phaseAnswers(data: AppData, tx: Transaction, strict: boolean): AnswerItem[] {
  const base = tx.aiAnswers4c ?? proposedAnswers(tx);
  const before = new Set(computeRequirements(tx, data, strict).map((r) => r.rule.id));
  return base.map((a) => {
    let adds: string[] = [];
    let removes: string[] = [];
    if (a.state === "proposed" && a.value !== null && Boolean(tx.conditions[a.key]) !== a.value) {
      const after = computeRequirements({ ...tx, conditions: { ...tx.conditions, [a.key]: a.value } }, data, strict);
      const afterIds = new Set(after.map((r) => r.rule.id));
      adds = after.filter((r) => !before.has(r.rule.id)).map((r) => r.rule.title);
      removes = [...before].filter((id) => !afterIds.has(id)).map((id) => computeRequirements(tx, data, strict).find((r) => r.rule.id === id)?.rule.title ?? id);
    }
    return { ...a, label: PHASE_LABEL[a.key], adds, removes, current: tx.conditions[a.key] };
  });
}

/** "To confirm" counts only proposals that differ from what the file says; an agreeing reading needs no action. */
export const answerCounts = (items: AnswerItem[]) => ({
  proposed: items.filter((a) => a.state === "proposed" && a.value !== null && Boolean(a.current) !== a.value).length,
  agrees: items.filter((a) => a.state === "proposed" && a.value !== null && Boolean(a.current) === a.value).length,
  conflicts: items.filter((a) => a.state === "conflict").length,
  noEvidence: items.filter((a) => a.state === "noEvidence").length,
  confirmed: items.filter((a) => a.state === "confirmed").length,
});

// ------------------------------------------------------------------ H · reconciliation

/** Which record a check's other side comes from, as the panel labels it (run 9 B). */
export type SideLabel = "File says" | "Plan on record" | "Payout request says";
export interface CheckItem extends RunCheck {
  decision?: AiDecision;
  blocks: boolean;
  /** What the model itself concluded, kept for the trace; the panel shows the record's side (critic X2). */
  modelAgrees: boolean;
  modelRequestValue: string;
  /** Run 9 (B): where `requestValue` comes from. The field keeps its recorded name; it is never something typed on a request. */
  sideLabel: SideLabel;
}
export interface Reconciliation {
  checks: CheckItem[];
  agree: CheckItem[];
  disagree: CheckItem[];
  other: CheckItem[];
  notFound: string[];
  openBlocks: number;
}

const FACTS: AiFact[] = ["price", "closingDate", "commissionRate", "split", "referral", "titleCompany", "cap"];
export const SIDE_LABEL: Record<string, SideLabel> = {
  price: "File says",
  closingDate: "File says",
  commissionRate: "File says",
  titleCompany: "File says",
  other: "File says",
  split: "Plan on record",
  cap: "Plan on record",
  referral: "Payout request says",
};

const normText = (s: string) => s.replace(/[^a-z0-9]/gi, "").toLowerCase();
/**
 * The record's side of each comparison (critic X2), computed here and never taken from the model. Run 9 (B): the payout
 * request reads its figures from the file, so price, closing date, commission rate and title company are the FILE's;
 * the split and the cap are the AGENT'S PLAN on record (agent record + cap module); only the referral is the request's,
 * because it is the one thing the agent adds there. A stale file is what disagrees with a signed document now.
 */
export function recordSide(
  data: AppData,
  tx: Transaction,
  fact: AiFact,
): { value: string | undefined; compare: (documentValue: string) => boolean | undefined; detail?: string } {
  const fr = tx.funding;
  const none = { value: undefined, compare: () => undefined };
  if (!fr) return none;
  const agent = data.people.find((p) => p.id === tx.agentId);
  switch (fact) {
    case "price": {
      const v = tx.price;
      return { value: fmtMoney(v), compare: (d) => { const n = toMoney(d); return n === undefined ? undefined : n === v; } };
    }
    case "closingDate": {
      const v = tx.closingDate?.slice(0, 10);
      return v ? { value: v, compare: (d) => { const i = toIsoDate(d); return i ? i === v : undefined; } } : none;
    }
    case "commissionRate":
      return { value: `${tx.commissionPct}%`, compare: (d) => { const m = /(\d+(?:\.\d+)?)\s*(%|percent)/i.exec(d); return m ? Number(m[1]) === tx.commissionPct : undefined; } };
    case "split": {
      // The record for a split is the agent's plan. A document that states another split (an uploaded commission
      // sheet, say) disagrees with the plan; nothing about a split is entered on the request.
      const plan = agent?.plan?.match(/\d+\/\d+/)?.[0];
      if (!plan || !agent?.plan) return none;
      return {
        value: agent.plan,
        compare: (d) => { const m = /(\d+)\s*\/\s*(\d+)/.exec(d); return m ? `${m[1]}/${m[2]}` === plan : undefined; },
      };
    }
    case "cap": {
      // Derived at render time from the agent record and the cap module, so the flag can never name a plan or a cap
      // figure the deal's agent does not have. The cap module does the arithmetic; H only reports what it says.
      if (!agent?.plan) return none;
      // Build critic X7 (run 9): the agent's plan decides whether there is a cap; the module being off is said as that.
      // X8: no person's name in the sentence (the documents beside it may name another agent).
      if (!agent.capPlan)
        return {
          value: `${agent.plan} · no cap on this plan`,
          compare: () => true,
          detail: `Plan on record: ${agent.plan}. It has no cap, so there is no cap position to check this commission against.`,
        };
      const st = data.settings.capTracking ? capStatus(data, agent.id) : null;
      if (!st)
        return {
          value: `${agent.plan} · cap tracking is off`,
          compare: () => true,
          detail: `Plan on record: ${agent.plan}. The plan has a cap, but cap tracking is off, so there is no cap position to check this commission against.`,
        };
      const sp = splitForDeal(data, tx, agent);
      const cut = Boolean(sp?.cut);
      return {
        value: `${agent.plan} · ${fmtMoney(st.remaining)} left of a ${fmtMoney(st.cap)} cap`,
        compare: () => !cut,
        detail: `Plan on record: ${agent.plan}, with ${fmtMoney(st.remaining)} left of a ${fmtMoney(st.cap)} cap this plan year (cap ledger). ${
          st.hit
            ? "The cap is already met, so the post-cap share applies."
            : cut
              ? "The plan share on this deal is more than what is left, so the split would be cut to the remainder."
              : "The plan share on this deal fits within what is left."
        }`,
      };
    }
    case "referral":
      return fr.referral
        ? { value: `${fr.referral.payee} · ${fmtMoney(fr.referral.amount)}`, compare: (d) => normText(d).includes(normText(fr.referral!.payee)) || undefined }
        : { value: "no referral on the payout request", compare: () => false };
    case "titleCompany": {
      const v = tx.parties.find((p) => p.role === "Title")?.name;
      return v ? { value: v, compare: (d) => normText(d).includes(normText(v.split(",")[0]!)) || normText(v).includes(normText(d.split(",")[0]!)) } : none;
    }
    default:
      return none;
  }
}

/**
 * H · what the documents say against the file and the agent's plan on record, fact by fact. Flags only; no figures
 * drafted. (Until run 9 the other side was a payout request that carried its own figures; it no longer does.)
 */
export function reconciliation(data: AppData, tx: Transaction): Reconciliation | undefined {
  const pkgId = tx.aiPackageId;
  const run = pkgId ? runH(pkgId) : undefined;
  if (!pkgId || !run) return undefined;
  const checks: CheckItem[] = run.checks
    .filter((c) => quoteVerified(pkgId, c.source, c.source.quote))
    .map((c) => {
      const decision = tx.aiDecisions?.[`H:${c.fact}:${c.source.documentId}:${c.source.lineStart}`];
      // Critic X2: the record's side is computed here, and so is agreement. The model's own verdict is kept as
      // `modelAgrees` and used only where the record holds nothing to compare with (other).
      const side = FACTS.includes(c.fact) ? recordSide(data, tx, c.fact) : undefined;
      const computed = side?.compare(c.documentValue);
      const agrees = computed === undefined ? c.agrees : computed;
      const requestValue = side?.value ?? c.requestValue;
      const severity = agrees ? ("info" as const) : c.severity === "info" ? ("check" as const) : c.severity;
      // The cap sentence comes from the record (plan + cap module), after what the documents promise.
      const detail = c.fact === "cap" && side?.detail ? `${c.detail} ${side.detail}` : c.detail;
      return {
        ...c,
        detail,
        agrees,
        requestValue,
        severity,
        modelAgrees: c.agrees,
        modelRequestValue: c.requestValue,
        sideLabel: SIDE_LABEL[c.fact] ?? "File says",
        ...(decision ? { decision } : {}),
        blocks: severity === "blocks" && !agrees,
      };
    })
    .sort((a, b) => Number(a.agrees) - Number(b.agrees) || FACTS.indexOf(a.fact) - FACTS.indexOf(b.fact));
  const known = checks.filter((c) => FACTS.includes(c.fact));
  return {
    checks,
    agree: known.filter((c) => c.agrees),
    disagree: known.filter((c) => !c.agrees),
    other: checks.filter((c) => !FACTS.includes(c.fact)),
    notFound: run.notFound,
    openBlocks: known.filter((c) => c.blocks && !c.decision).length,
  };
}

export const checkKey = (c: RunCheck) => `H:${c.fact}:${c.source.documentId}:${c.source.lineStart}`;

// ------------------------------------------------------------------ I · where the AI shows up

export interface AiSummaryLine {
  txId: string;
  address: string;
  text: string;
  to: string;
  kind: "E" | "F" | "G" | "H";
}

/** What the AI has for this person right now, one line per item, each with the place it applies. */
export const metered = (tx: Transaction, key: string) => Boolean(tx.aiMetered?.[`${key}:v1`]);

export function aiSummaryFor(data: AppData, actor: Person, visible: Transaction[], strictOf: (tx: Transaction) => boolean): AiSummaryLine[] {
  const out: AiSummaryLine[] = [];
  const reviewer = actor.role === "reviewer" || actor.role === "broker" || actor.role === "office_manager" || actor.role === "tc";
  for (const tx of visible.filter(isAiFile)) {
    const strict = strictOf(tx);
    if (reviewer) {
      const fl = firstLook(data, tx);
      // Critic X9: counts only once the report has been opened (metered); before that, say it is available.
      if (fl && fl.open && tx.lane === "pending_review")
        out.push({
          txId: tx.id,
          address: tx.address,
          kind: "E",
          text: metered(tx, "E") ? `First look: ${fl.blocks} block review, ${fl.toCheck} to check` : withPricing("First look available (one metered call opens it)"),
          to: `/reviews/${tx.id}`,
        });
    }
    for (const am of amendmentsOf(data, tx).slice(0, 1)) {
      const r = am.pkgDocId ? amendmentReading(data, tx, am.pkgDocId) : undefined;
      if (r && r.open && (tx.agentId === actor.id || reviewer))
        out.push({
          txId: tx.id,
          address: tx.address,
          kind: "F",
          text: metered(tx, `F:${am.pkgDocId}`)
            ? `${am.name.replace(/\.pdf$/, "").replace(/_/g, " ")} read: ${r.terms.length} change${r.terms.length === 1 ? "" : "s"}, ${r.open} to confirm`
            : withPricing(`${am.name.replace(/\.pdf$/, "").replace(/_/g, " ")}: reading available (one metered call opens it)`),
          to: `/transactions/${tx.id}?tab=documents`,
        });
    }
    if (tx.agentId === actor.id || actor.role === "tc") {
      const c = answerCounts(phaseAnswers(data, tx, strict));
      if (tx.aiAnswers4c && c.proposed + c.conflicts)
        out.push({ txId: tx.id, address: tx.address, kind: "G", text: `${c.proposed} answer${c.proposed === 1 ? "" : "s"} to confirm${c.conflicts ? `, ${c.conflicts} conflict` : ""}`, to: `/transactions/${tx.id}?tab=details` });
      else if (!tx.aiAnswers4c && !tx.locked)
        out.push({ txId: tx.id, address: tx.address, kind: "G", text: withPricing("Phase answers not read yet (one metered call reads the documents)"), to: `/transactions/${tx.id}?tab=details` });
    }
    if (actor.role === "office_manager" || actor.role === "broker") {
      const rc = tx.funding && !tx.funding.postedAt ? reconciliation(data, tx) : undefined;
      if (rc && rc.disagree.length)
        out.push({
          txId: tx.id,
          address: tx.address,
          kind: "H",
          text: metered(tx, "H") ? `Payouts: ${rc.disagree.length} fact${rc.disagree.length === 1 ? "" : "s"} on the file or the plan disagree with the documents` : withPricing("Payout check available (one metered call opens it)"),
          to: `/payouts#${tx.id}`,
        });
    }
  }
  return out;
}
