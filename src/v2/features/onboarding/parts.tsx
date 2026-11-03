/** Onboarding building blocks, built on the page kit so chips and tones match every page. */
import type { ElementType, ReactNode } from "react";
import {
  BookOpenCheck,
  FileText,
  GraduationCap,
  Lightbulb,
  PenLine,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { Chip, type Tone } from "@/v2/components/kit";
import {
  CLASS_LABEL,
  ITEM_STATE_LABEL,
  STAGE_LABEL,
  type RecruitStage,
} from "@/v2/domain/onboarding";
import type { OnbItemState, OnbKind, ProvisionClass } from "@/v2/domain/types";
import { cn } from "@/lib/utils";

const STAGE_TONE: Record<RecruitStage, Tone> = {
  invited: "muted",
  in_progress: "info",
  needs_correction: "urgent",
  in_review: "warn",
  ready: "ok",
  active: "ok",
  withdrawn: "muted",
};
export const StageChip = ({ stage }: { stage: RecruitStage }) => (
  <Chip tone={STAGE_TONE[stage]}>{STAGE_LABEL[stage]}</Chip>
);

const ITEM_TONE: Record<OnbItemState, Tone> = {
  not_started: "muted",
  submitted: "warn",
  approved: "ok",
  needs_correction: "urgent",
  waived: "ok",
};
export const ItemChip = ({ state }: { state: OnbItemState }) => (
  <Chip tone={ITEM_TONE[state]}>{ITEM_STATE_LABEL[state]}</Chip>
);

const CLASS_TONE: Record<ProvisionClass, Tone> = {
  reuse: "ok",
  extend: "info",
  build: "brand",
  unknown: "warn",
};
export const ClassChip = ({ cls }: { cls: ProvisionClass }) => (
  <Chip tone={CLASS_TONE[cls]}>{CLASS_LABEL[cls]}</Chip>
);

export const KIND_ICON: Record<OnbKind, ElementType> = {
  profile: UserRound,
  document: FileText,
  signature: PenLine,
  verification: ShieldCheck,
  training: GraduationCap,
  policy: BookOpenCheck,
};

export function ProgressBar({ pct, className }: { pct: number; className?: string }) {
  return (
    <div className={cn("h-2 overflow-hidden rounded-full bg-secondary", className)}>
      <div className="h-full rounded-full bg-ok transition-all" style={{ width: `${pct}%` }} />
    </div>
  );
}

/** "Why this exists": the evidence behind the feature, so a demo never outruns its sources. */
export function EvidenceNote({ children }: { children: ReactNode }) {
  return (
    <details className="surface-card mt-6 px-4 py-3 text-sm">
      <summary className="flex cursor-pointer items-center gap-2 font-semibold text-foreground">
        <Lightbulb className="size-4 text-brand" /> Why this exists
        <Chip className="ml-auto">Synthetic data</Chip>
      </summary>
      <div className="mt-2 space-y-1.5 text-muted-foreground">{children}</div>
    </details>
  );
}
