import { Link, useNavigate } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { useActiveActor, usePrd03Data } from "@/prd03/store";
import { useTasksData } from "@/prd03/tasks/store";
import { homeTaskSections } from "@/prd03/tasks/attention";
import { todayItems } from "@/prd03/home/homeFeed";
import { useResourcesData } from "@/prd03/resources/store";
import { today } from "@/prd03/dates";
import { useEffect, useState, type ElementType } from "react";
import { ArrowRight, CalendarDays, CheckSquare, Clock, Gauge, Home, UserPlus } from "lucide-react";
import { isOfficeLevel, type Role } from "@/lib/roles";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type Detail = {
  key: string;
  title: string;
  description: string;
  items: string[];
  ctaLabel: string;
  ctaToast: string;
};

const details: Record<string, Detail> = {
  tasks: {
    key: "tasks",
    title: "Tasks due",
    description: "3 tasks need your attention",
    items: [
      "Upload inspection report — due today",
      "Follow up with buyer lead — due today",
      "Review contract amendment — due tomorrow",
    ],
    ctaLabel: "Open Tasks",
    ctaToast: "This would open your Tasks view",
  },
  events: {
    key: "events",
    title: "Events today",
    description: "2 events on your calendar",
    items: [
      "9:00 AM · Team Huddle, Austin Office",
      "1:30 PM · Buyer Consultation with the Millers",
    ],
    ctaLabel: "Open Calendar",
    ctaToast: "This would open your Calendar",
  },
  closings: {
    key: "closings",
    title: "Closing this week",
    description: "1 transaction closing soon",
    items: ["1234 Oak Meadow Dr — closing Friday, 9/18"],
    ctaLabel: "Open Deal Tracker",
    ctaToast: "This would open Deal Tracker",
  },
  officePipeline: {
    key: "officePipeline",
    title: "Office Pipeline Health",
    description: "18 of 22 transactions on track across Austin Central Office",
    items: [
      "18 transactions on track",
      "3 transactions at risk — missing documents",
      "1 transaction blocked — financing contingency",
    ],
    ctaLabel: "Open Office Pipeline",
    ctaToast: "This would open Deal Tracker filtered to your office",
  },
  leads: {
    key: "leads",
    title: "New leads",
    description: "2 new leads since yesterday",
    items: [
      "Web inquiry — 4 bed home in Westlake, submitted this morning",
      "Referral from past client — condo downtown",
    ],
    ctaLabel: "Open Leads",
    ctaToast: "This would open your Leads view",
  },
};

type Stat = {
  icon: ElementType;
  value: string;
  label: string;
  sub?: string;
  linkLabel?: string;
  detailKey?: keyof typeof details;
};

const stats: Stat[] = [
  { icon: Clock, value: "9:00 AM", label: "Next up", sub: "Team Huddle · Austin Office" },
  { icon: CheckSquare, value: "3", label: "Tasks due", linkLabel: "View tasks", detailKey: "tasks" },
  {
    icon: CalendarDays,
    value: "2",
    label: "Events today",
    linkLabel: "View calendar",
    detailKey: "events",
  },
  {
    icon: Home,
    value: "1",
    label: "Closing this week",
    linkLabel: "View closings",
    detailKey: "closings",
  },
  { icon: UserPlus, value: "2", label: "New leads", linkLabel: "View leads", detailKey: "leads" },
];

const officePipelineStat: Stat = {
  icon: Gauge,
  value: "18 of 22",
  label: "Office Pipeline Health",
  linkLabel: "View office pipeline",
  detailKey: "officePipeline",
};

export function TodayCard({
  focusKey,
  onFocusHandled,
  role = "Agent",
  empty = false,
}: {
  focusKey?: string | null;
  onFocusHandled?: () => void;
  role?: Role;
  empty?: boolean;
} = {}) {
  const actor = useActiveActor(), directory = usePrd03Data(), tasks = useTasksData();
  const sections = homeTaskSections(actor.person, directory, tasks, empty);
  const resources = useResourcesData();
  const items = todayItems(actor.person, directory, tasks, resources, empty, today());
  const navigate = useNavigate();
  const taskStats = stats.map(stat => stat.detailKey === "tasks" ? { ...stat, value: String(sections.dueToday.length) } : stat);
  const visibleStats = isOfficeLevel(role) ? [...taskStats, officePipelineStat] : taskStats;
  const [openKey, setOpenKey] = useState<string | null>(null);

  useEffect(() => {
    if (focusKey) {
      setOpenKey(focusKey);
      onFocusHandled?.();
    }
  }, [focusKey, onFocusHandled]);
  const active = openKey === "tasks" ? { ...details["tasks"], description: `${sections.dueToday.length} tasks due today${items.length > sections.dueToday.length ? ` · ${items.length - sections.dueToday.length} reservations and shifts` : ""}`, items: items.map(r => r.key) } : openKey ? details[openKey] : null;

  return (
    <section className="surface-card px-4 py-3">
      <h3 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Today</h3>
      {empty ? (
        <p className="py-4 text-center text-sm text-muted-foreground">
          Nothing scheduled — enjoy the quiet moment.
        </p>
      ) : (
      <div className="mt-2 overflow-x-auto">
        <div
          className={`grid min-w-[560px] divide-x divide-border/70 ${
            visibleStats.length === 6 ? "grid-cols-6" : "grid-cols-5"
          }`}
        >
          {visibleStats.map((stat) => {
            const Icon = stat.icon;
            return (
              <div
                key={stat.label}
                className="flex flex-col items-center justify-center gap-0.5 px-3 text-center"
              >
                <span className="flex items-center gap-1.5 text-sm font-bold leading-tight text-foreground">
                  <Icon className="size-3.5 shrink-0 text-primary" />
                  {stat.value}
                </span>
                <span className="truncate text-[11px] font-medium leading-tight text-muted-foreground">
                  {stat.label}
                </span>
                {stat.linkLabel && stat.detailKey ? (
                  <button
                    type="button"
                    onClick={() => { if (stat.detailKey) setOpenKey(stat.detailKey); }}
                    className="inline-flex items-center gap-0.5 rounded text-[11px] font-semibold text-primary transition-colors hover:underline active:opacity-70"
                  >
                    {stat.linkLabel}
                    <ArrowRight className="h-3 w-3" />
                  </button>
                ) : (
                  <span className="text-[11px] leading-tight text-muted-foreground">
                    {stat.sub}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>
      )}

      <Dialog open={!!active} onOpenChange={(o) => !o && setOpenKey(null)}>
        <DialogContent className="sm:max-w-md">
          {active && (
            <>
              <DialogHeader>
                <DialogTitle>{active.title}</DialogTitle>
                <DialogDescription>{active.description}</DialogDescription>
              </DialogHeader>
              {openKey === "tasks" && !items.length && <p className="text-sm text-muted-foreground">Nothing scheduled — enjoy the quiet moment.</p>}
              <ul className="space-y-2">
                {active.items.map((item) => (
                  <li
                    key={item}
                    className="rounded-lg border border-border bg-secondary/40 px-3 py-2 text-sm text-foreground"
                  >
                    {openKey === "tasks" ? (() => {
                      const row = items.find(r => r.key === item);
                      if (row?.taskId) return <Link to="/tasks/$taskId" params={{ taskId: row.taskId }} search={{ from: "/" }} className="text-primary hover:underline">{row.title}</Link>;
                      const link = row?.entry?.link;
                      if (link?.to === "/calendar/resources/$resourceId") return <Link to={link.to} params={link.params} search={link.search} className="text-primary hover:underline">{row?.title}</Link>;
                      return row?.title;
                    })() : item}
                  </li>
                ))}
              </ul>
              <Button
                type="button"
                onClick={() => {
                  if (openKey === "tasks") void navigate({ to: "/tasks", search: { summary: "today", status: "all" } });
                  else toast(active.ctaToast);
                  setOpenKey(null);
                }}
                className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
              >
                {active.ctaLabel}
                <ArrowRight className="h-4 w-4" />
              </Button>
            </>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
