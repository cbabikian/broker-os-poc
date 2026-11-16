/**
 * Broker OS page kit. Every POC page is built from these so naming, chips, links and
 * empty states read the same everywhere. One status vocabulary lives here.
 */
import { TEAM_CHIP, usePolished } from "@/lib/polish";
import type { ElementType, ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Check, Circle, Inbox } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ReqStatus } from "@/domain/requirements";
import { REQ_LABEL } from "@/domain/requirements";
import type { Person, ReviewLane, StageState, Transaction } from "@/domain/types";
import { LANE_LABEL, STAGE_LABEL } from "@/domain/format";

// ---------- layout ----------
export function PageHeader({
  eyebrow,
  title,
  subtitle,
  actions,
  icon: Icon,
}: {
  eyebrow?: string;
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  icon?: ElementType;
}) {
  return (
    <header className="mb-6 flex flex-wrap items-end gap-3">
      <div className="min-w-0 flex-1">
        {eyebrow && (
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            {eyebrow}
          </p>
        )}
        <h1 className="mt-0.5 flex items-center gap-2 text-[26px] font-semibold tracking-tight text-foreground md:text-[30px]">
          {Icon && <Icon className="size-6 text-primary" />}
          {title}
        </h1>
        {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

export function Card({
  title,
  action,
  children,
  className,
  pad = true,
}: {
  title?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  pad?: boolean;
}) {
  return (
    <section className={cn("surface-card overflow-hidden", className)}>
      {(title || action) && (
        <div className="flex items-center gap-2 px-5 pb-1 pt-4">
          {title && <h2 className="text-[15px] font-semibold text-foreground">{title}</h2>}
          {action && <div className="ml-auto flex items-center gap-2">{action}</div>}
        </div>
      )}
      <div className={pad ? (title || action ? "px-5 pb-5 pt-2" : "p-5") : ""}>{children}</div>
    </section>
  );
}

export function EmptyState({
  title,
  body,
  icon: Icon = Inbox,
}: {
  title: string;
  body?: string;
  icon?: ElementType;
}) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
      <Icon className="size-7 text-muted-foreground" />
      <p className="mt-2 text-sm font-medium text-foreground">{title}</p>
      {body && <p className="mt-1 max-w-sm text-sm text-muted-foreground">{body}</p>}
    </div>
  );
}

export function Stat({
  label,
  value,
  tone = "default",
  hint,
}: {
  label: string;
  value: ReactNode;
  tone?: Tone | "default";
  hint?: ReactNode;
}) {
  return (
    <div className="surface-card px-5 py-4">
      <p className="text-[13px] font-medium text-muted-foreground">{label}</p>
      <p
        className={cn(
          "mt-1 text-[28px] font-semibold leading-tight tabular-nums",
          tone !== "default" && TONE_TEXT[tone],
        )}
      >
        {value}
      </p>
      {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

// ---------- chips ----------
export type Tone = "ok" | "warn" | "urgent" | "info" | "muted" | "brand";
const TONE: Record<Tone, string> = {
  ok: "bg-ok-soft text-ok",
  warn: "bg-warn-soft text-warn",
  urgent: "bg-urgent-soft text-urgent",
  info: "bg-info-soft text-info",
  muted: "bg-secondary text-muted-foreground",
  brand: "bg-brand-soft text-brand",
};
const TONE_TEXT: Record<Tone, string> = {
  ok: "text-ok",
  warn: "text-warn",
  urgent: "text-urgent",
  info: "text-info",
  muted: "text-muted-foreground",
  brand: "text-brand",
};

export function Chip({
  tone = "muted",
  children,
  className,
}: {
  tone?: Tone;
  children: ReactNode;
  className?: string;
}) {
  // Polished view: chips that label the prototype for the team are not shown.
  const polished = usePolished();
  if (polished && typeof children === "string" && TEAM_CHIP.test(children)) return null;
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium",
        TONE[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export const REQ_TONE: Record<ReqStatus, Tone> = {
  approved: "ok",
  on_file: "info",
  denied: "urgent",
  exempt: "ok",
  exemption_requested: "warn",
  required_now: "urgent",
  required_later: "muted",
  recommended: "muted",
};
export const ReqChip = ({ status }: { status: ReqStatus }) => (
  <Chip tone={REQ_TONE[status]}>{REQ_LABEL[status]}</Chip>
);

export const LANE_TONE: Record<ReviewLane, Tone> = {
  submission_required: "warn",
  pending_review: "info",
  needs_correction: "urgent",
  approved: "ok",
  none: "muted",
};
export const LaneChip = ({ lane }: { lane: ReviewLane }) => (
  <Chip tone={LANE_TONE[lane]}>{LANE_LABEL[lane]}</Chip>
);

export const FundingChip = ({ type }: { type?: "table" | "standard" | undefined }) =>
  type ? (
    <Chip tone={type === "table" ? "brand" : "muted"}>
      {type === "table" ? "Paid at the table" : "Paid after closing"}
    </Chip>
  ) : null;

export function Avatar({
  person,
  size = "sm",
}: {
  person?: Person | undefined;
  size?: "sm" | "md";
}) {
  return (
    <span
      title={person?.name}
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full bg-accent font-semibold text-accent-foreground",
        size === "sm" ? "size-6 text-[10px]" : "size-9 text-xs",
      )}
    >
      {person?.initials ?? "?"}
    </span>
  );
}

export function PersonChip({ person, sub }: { person?: Person | undefined; sub?: ReactNode }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-2">
      <Avatar person={person} />
      <span className="min-w-0">
        <span className="block truncate text-sm text-foreground">{person?.name ?? "Unknown"}</span>
        {sub && <span className="block truncate text-xs text-muted-foreground">{sub}</span>}
      </span>
    </span>
  );
}

/** The one way a deal is referenced anywhere: address + ref, links to the record. */
export function DealLink({
  tx,
  className,
  tab,
}: {
  tx: Transaction;
  className?: string;
  tab?: string;
}) {
  return (
    <Link
      to="/transactions/$txId"
      params={{ txId: tx.id }}
      search={tab ? { tab } : {}}
      className={cn("font-medium text-foreground hover:text-primary hover:underline", className)}
    >
      {tx.address}
    </Link>
  );
}

export function StageTrack({ stages, compact }: { stages: StageState[]; compact?: boolean }) {
  return (
    <ol className={cn("flex flex-wrap items-center", compact ? "gap-1" : "gap-x-2 gap-y-1")}>
      {stages.map((s, i) => (
        <li key={s.id} className="flex items-center gap-1">
          {i > 0 && (
            <span className={cn("h-px", compact ? "w-2" : "w-4", s.done ? "bg-ok" : "bg-border")} />
          )}
          <span
            title={STAGE_LABEL[s.id]}
            className={cn(
              "inline-flex items-center gap-1 rounded-full text-[11px] font-semibold",
              compact ? "size-5 justify-center" : "px-2 py-0.5",
              s.done ? "bg-ok-soft text-ok" : "bg-secondary text-muted-foreground",
            )}
          >
            {s.done ? <Check className="size-3" /> : <Circle className="size-2.5" />}
            {!compact && STAGE_LABEL[s.id]}
          </span>
        </li>
      ))}
    </ol>
  );
}

// ---------- controls ----------
export function Select<T extends string>({
  value,
  onChange,
  options,
  label,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
  label: string;
}) {
  return (
    <label className="inline-flex items-center gap-2 text-sm">
      <span className="sr-only">{label}</span>
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
        className="h-9 rounded-full border border-border bg-surface px-3 pr-8 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring/30"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: ReactNode; count?: number }[];
}) {
  return (
    <div className="inline-flex flex-wrap gap-0.5 rounded-[14px] bg-secondary p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[13px] transition-colors",
            value === o.value
              ? "bg-card font-semibold text-foreground shadow-card"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {o.label}
          {o.count !== undefined && (
            <span
              className={cn(
                "rounded-full px-1.5 text-[11px] font-semibold tabular-nums",
                value === o.value ? "bg-accent text-accent-foreground" : "bg-card",
              )}
            >
              {o.count}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

export function Btn({
  children,
  onClick,
  variant = "primary",
  disabled,
  title,
  type = "button",
  size = "md",
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: "primary" | "outline" | "ghost" | "danger";
  disabled?: boolean;
  title?: string;
  type?: "button" | "submit";
  size?: "sm" | "md";
}) {
  return (
    <button
      type={type}
      title={title}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "inline-flex items-center justify-center gap-1.5 rounded-full font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-45",
        size === "sm" ? "px-3 py-1 text-xs" : "px-4 py-2 text-sm",
        variant === "primary" && "bg-primary text-primary-foreground hover:bg-primary/90",
        variant === "outline" && "border border-primary/40 bg-surface text-primary hover:bg-accent",
        variant === "ghost" && "text-muted-foreground hover:bg-secondary hover:text-foreground",
        variant === "danger" &&
          "border border-urgent/40 bg-surface text-urgent hover:bg-urgent-soft",
      )}
    >
      {children}
    </button>
  );
}

/** Marks an area that only exists with the Broker OS SKU, so the boundary is visible in demos. */
export function BrokerOSTag() {
  if (usePolished()) return null;
  return <Chip tone="brand">Broker OS</Chip>;
}
