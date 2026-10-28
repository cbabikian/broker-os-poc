import { useNavigate } from "@tanstack/react-router";
import { useActiveActor, usePrd03Data } from "@/prd03/store";
import { useTasksData } from "@/prd03/tasks/store";
import { homeTaskSections } from "@/prd03/tasks/attention";
import { useEffect, useState, type ElementType } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  Camera,
  CheckCircle2,
  FileWarning,
  ShieldCheck,
  UserX,
  ShieldAlert,
} from "lucide-react";
import { isOfficeLevel, type Role } from "@/lib/roles";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";

type TagTone = "urgent" | "warn" | "info" | "ok";

type AttentionItem = {
  id: string;
  icon: ElementType;
  title: string;
  subtitle: string;
  tag: string;
  tone: TagTone;
  note: string;
  noteTone?: TagTone;
  href?: string;
  detail?: {
    body: string;
    actionLabel: string;
    actionToast: string;
    linkLabel?: string;
    linkToast?: string;
    resolveStyle: "strike" | "tag";
    resolvedTag?: string;
  };
};

const toneClasses: Record<TagTone, string> = {
  urgent: "bg-urgent text-urgent-foreground",
  warn: "bg-warn text-warn-foreground",
  info: "bg-info-soft text-info",
  ok: "bg-ok-soft text-ok",
};

const noteToneClasses: Record<TagTone, string> = {
  urgent: "text-urgent font-semibold",
  warn: "text-warn font-semibold",
  info: "text-muted-foreground",
  ok: "text-ok font-semibold",
};

const items: AttentionItem[] = [
  {
    id: "doc",
    icon: FileWarning,
    title: "1234 Oak Meadow Dr",
    subtitle: "Purchase · Closing 9/18/2026",
    tag: "Missing Document",
    tone: "urgent",
    note: "Due today",
    noteTone: "urgent",
    detail: {
      body: "Disclosure document is missing for 1234 Oak Meadow Dr. Required before closing on 9/18/2026.",
      actionLabel: "Upload Document",
      actionToast: "Document uploaded",
      linkLabel: "Open in Deal Tracker →",
      linkToast: "This would open 1234 Oak Meadow Dr in Deal Tracker",
      resolveStyle: "strike",
    },
  },
  {
    id: "followup",
    icon: UserX,
    title: "Buyer Consultation Follow-up",
    subtitle: "James & Sarah Miller",
    tag: "Task Overdue",
    tone: "urgent",
    note: "1 day overdue",
    noteTone: "urgent",
    detail: {
      body: "No follow-up logged with James & Sarah Miller since their last showing 3 days ago. This lead may go cold.",
      actionLabel: "Log Follow-up",
      actionToast: "Follow-up logged",
      linkLabel: "Open in Relationships →",
      linkToast: "This would open James & Sarah Miller in Relationships",
      resolveStyle: "strike",
    },
  },
  {
    id: "policy",
    icon: ShieldCheck,
    title: "Agency Policy Acknowledgement",
    subtitle: "2 agents need to complete",
    tag: "Compliance",
    tone: "warn",
    note: "Due in 3 days",
    noteTone: "warn",
    detail: {
      body: "2 agents in your office have not acknowledged the updated Agency Policy; your acknowledgement is also required as a listed agent on shared transactions.",
      actionLabel: "Acknowledge Policy",
      actionToast: "Policy acknowledged",
      resolveStyle: "tag",
      resolvedTag: "✓ Acknowledged",
    },
  },
  {
    id: "photos",
    icon: Camera,
    title: "Listing Photos Needed",
    subtitle: "5678 Maple Ridge Ln",
    tag: "Action Needed",
    tone: "info",
    note: "Due in 2 days",
    detail: {
      body: "Your listing at 5678 Maple Ridge Ln is missing photos, limiting its marketing reach. 7 days remain in the current push.",
      actionLabel: "Upload Photos",
      actionToast: "Photos uploaded",
      linkLabel: "Open in Deal Tracker →",
      linkToast: "This would open 5678 Maple Ridge Ln in Deal Tracker",
      resolveStyle: "strike",
    },
  },
];

const officeWideItem: AttentionItem = {
  id: "office-compliance",
  icon: ShieldAlert,
  title: "3 agents have overdue compliance items",
  subtitle: "Austin Central Office",
  tag: "Compliance",
  tone: "warn",
  note: "Office-wide",
  noteTone: "warn",
  detail: {
    body: "Three agents in your office have compliance items past due. Review and follow up from the office compliance view.",
    actionLabel: "Acknowledge",
    actionToast: "Office compliance review noted",
    linkLabel: "View →",
    linkToast: "This would open your office compliance view",
    resolveStyle: "tag",
    resolvedTag: "✓ Reviewed",
  },
};

const extraItems: AttentionItem[] = [
  {
    id: "expiring",
    icon: CalendarClock,
    title: "Listing Agreement Expiring",
    subtitle: "3344 Cedar Hollow Dr",
    tag: "Action Needed",
    tone: "info",
    note: "Expires in 6 days",
  },
  {
    id: "stale",
    icon: UserX,
    title: "Stale Lead — No Contact",
    subtitle: "Priya Raman · Web inquiry",
    tag: "Task Overdue",
    tone: "warn",
    note: "9 days since contact",
    noteTone: "warn",
  },
  {
    id: "unsigned",
    icon: FileWarning,
    title: "Unsigned Disclosure",
    subtitle: "9101 Sunset Blvd #4B",
    tag: "Compliance",
    tone: "warn",
    note: "Due in 4 days",
    noteTone: "warn",
  },
];

function Row({
  item,
  resolved,
  resolvedTag,
  onClick,
}: {
  item: AttentionItem;
  resolved?: boolean;
  resolvedTag?: string | undefined;
  onClick?: (() => void) | undefined;
}) {
  const Icon = resolved ? CheckCircle2 : item.icon;
  const tag = resolvedTag ?? item.tag;
  const tone: TagTone = resolved || resolvedTag ? "ok" : item.tone;
  const isStruck = resolved && !resolvedTag;

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      className="flex w-full items-start gap-2.5 rounded-lg border border-transparent px-2 py-1 text-left transition-colors hover:border-border hover:bg-secondary/60 disabled:cursor-default disabled:hover:border-transparent disabled:hover:bg-transparent"
    >
      <span
        className={`mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-md ${
          tone === "urgent"
            ? "bg-urgent-soft text-urgent"
            : tone === "warn"
              ? "bg-warn-soft text-warn"
              : tone === "ok"
                ? "bg-ok-soft text-ok"
                : "bg-info-soft text-info"
        }`}
      >
        <Icon className="size-3.5" />
      </span>
      <span className="min-w-0 flex-1">
        <span
          className={`block ${item.href ? "whitespace-normal break-words" : "truncate"} text-sm font-semibold leading-tight ${isStruck ? "text-muted-foreground line-through" : ""}`}
        >
          {item.title}
          <span className="ml-1.5 text-[11px] font-normal text-muted-foreground">
            · {item.subtitle}
          </span>
        </span>
      </span>
      <span className="flex shrink-0 flex-col items-end gap-0.5">
        <span
          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${toneClasses[tone]}`}
        >
          {tag}
        </span>
        <span className={`text-[11px] ${noteToneClasses[item.noteTone ?? "info"]}`}>
          {resolved ? "Resolved" : item.note}
        </span>
      </span>
    </button>
  );
}

export function NeedsAttentionCard({
  policyAcknowledged = false,
  onPolicyAcknowledged,
  focusId,
  onFocusHandled,
  role = "Agent",
  empty = false,
}: {
  policyAcknowledged?: boolean;
  onPolicyAcknowledged?: () => void;
  focusId?: string | null;
  onFocusHandled?: () => void;
  role?: Role;
  empty?: boolean;
} = {}) {
  const actor = useActiveActor(), directory = usePrd03Data(), tasks = useTasksData();
  const sections = homeTaskSections(actor.person, directory, tasks, empty);
  const navigate = useNavigate();
  const visibleItems: AttentionItem[] = sections.attention.map(item => ({ id: item.id, icon: FileWarning, title: item.title, subtitle: item.origin, tag: item.reasonLabel, tone: item.reason === "overdue" ? "urgent" : item.reason === "changes" || item.reason === "review" || item.reason === "poll" ? "warn" : "info", note: item.dueText, href: item.href }));
  const showEmpty = empty || visibleItems.length === 0;
  const [openId, setOpenId] = useState<string | null>(null);

  useEffect(() => {
    if (focusId) {
      setOpenId(focusId);
      onFocusHandled?.();
    }
  }, [focusId, onFocusHandled]);
  const [resolved, setResolved] = useState<Record<string, string | true>>({});
  const [allOpen, setAllOpen] = useState(false);

  const active = [...visibleItems, ...items, officeWideItem].find((i) => i.id === openId) ?? null;

  return (
    <section className="priority-card flex flex-col px-5 py-4">
      <div className="mb-1 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="flex size-7 items-center justify-center rounded-lg bg-urgent-soft text-urgent">
            <AlertTriangle className="size-4" />
          </span>
          <h2 className="text-lg font-bold tracking-tight">Needs Your Attention</h2>
        </div>
        <button
          type="button"
          onClick={() => { void navigate({ to: "/tasks", search: sections.search }); }}
          className="text-sm font-semibold text-primary hover:underline"
        >
          View all ({sections.attentionCount})
        </button>
      </div>

      {showEmpty ? (
        <div className="flex flex-col items-center gap-1 py-8 text-center">
          <span className="flex size-9 items-center justify-center rounded-full bg-ok-soft text-ok">
            <CheckCircle2 className="size-5" />
          </span>
          <p className="text-sm font-semibold">You're all caught up!</p>
          <p className="text-xs text-muted-foreground">
            Nothing needs your attention right now — check back later.
          </p>
        </div>
      ) : (
      <div className="mt-2 flex flex-col gap-1">
        {visibleItems.map((item) => {
          const res =
            item.id === "policy" && policyAcknowledged ? "✓ Acknowledged" : resolved[item.id];
          return (
            <Row
              key={item.id}
              item={item}
              resolved={Boolean(res)}
              resolvedTag={typeof res === "string" ? res : undefined}
              onClick={() => { if (item.href) void navigate({ href: item.href }); else setOpenId(item.id); }}
            />
          );
        })}
      </div>
      )}

      <Dialog open={Boolean(active)} onOpenChange={(o) => !o && setOpenId(null)}>
        <DialogContent>
          {active?.detail ? (
            <>
              <DialogHeader>
                <DialogTitle>{active.title}</DialogTitle>
                <DialogDescription>{active.detail.body}</DialogDescription>
              </DialogHeader>
              {!active.detail.linkLabel ? (
                <button
                  type="button"
                  onClick={() => toast("This would open your compliance checklist")}
                  className="self-start text-sm font-semibold text-primary hover:underline"
                >
                  View compliance details →
                </button>
              ) : null}
              <DialogFooter className="sm:justify-between">
                {active.detail.linkLabel ? (
                  <button
                    type="button"
                    onClick={() => toast(active.detail?.linkToast ?? "")}
                    className="text-sm font-semibold text-primary hover:underline"
                  >
                    {active.detail.linkLabel}
                  </button>
                ) : (
                  <span />
                )}
                <Button
                  onClick={() => {
                    const d = active.detail;
                    if (!d) return;
                    toast.success(d.actionToast);
                    if (active.id === "policy") onPolicyAcknowledged?.();
                    setResolved((r) => ({
                      ...r,
                      [active.id]: d.resolveStyle === "tag" ? d.resolvedTag ?? true : true,
                    }));
                    setOpenId(null);
                  }}
                >
                  {active.detail.actionLabel}
                  <ArrowRight className="size-4" />
                </Button>
              </DialogFooter>
            </>
          ) : null}
        </DialogContent>
      </Dialog>

      <Sheet open={allOpen} onOpenChange={setAllOpen}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-md">
          <SheetHeader>
            <SheetTitle>Needs Your Attention</SheetTitle>
            <SheetDescription>
              All {empty ? 0 : visibleItems.length + extraItems.length} items waiting on you
            </SheetDescription>
          </SheetHeader>
          <div className="flex flex-col gap-1 px-4 pb-6">
            {[...visibleItems, ...extraItems].map((item) => {
              const res =
            item.id === "policy" && policyAcknowledged ? "✓ Acknowledged" : resolved[item.id];
              return (
                <Row
                  key={item.id}
                  item={item}
                  resolved={Boolean(res)}
                  resolvedTag={typeof res === "string" ? res : undefined}
                />
              );
            })}
          </div>
        </SheetContent>
      </Sheet>
    </section>
  );
}
