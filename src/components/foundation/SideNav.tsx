import { useEffect, useState, type ElementType } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import {
  BarChart3,
  CalendarDays,
  ListChecks,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FolderOpen,
  DoorOpen,
  Heart,
  Home,
  PenTool,
  Plus,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { SummitMark } from "./SummitMark";
import { useActiveActor, usePrd03Data } from "@/prd03/store";
import { useTasksData } from "@/prd03/tasks/store";
import { taskNavItems } from "@/prd03/tasks/selectors";
import { today } from "@/prd03/dates";
import { unansweredRsvps } from "@/prd03/home/homeFeed";

/** Small dot on Calendar while Melissa has an unanswered, still-open required RSVP. */
function useCalendarDot() {
  const data = usePrd03Data();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return false;
  try { return unansweredRsvps(data, today()).length > 0; } catch { return false; }
}

type NavItem = { label: string; icon: ElementType; to?: "/" | "/tasks" | "/tasks/sent" | "/tasks/department" | "/calendar" | "/calendar/events" | "/calendar/resources"; active?: boolean; dot?: boolean };

const primaryItems: NavItem[] = [
  { label: "Home", icon: Home, to: "/" },
  { label: "Contacts", icon: Users },
  { label: "Tasks", icon: ListChecks, to: "/tasks" },
  { label: "Calendar", icon: CalendarDays, to: "/calendar" },
  { label: "Deal Tracker", icon: FolderOpen },
];

const transactItems: NavItem[] = [
  { label: "Authentisign", icon: PenTool },
  { label: "Relationships", icon: Heart },
  { label: "Analytics", icon: BarChart3 },
];

function NavRow({
  item,
  collapsed,
  indented,
}: {
  item: NavItem;
  collapsed: boolean;
  indented?: boolean;
}) {
  const Icon = item.icon;
  const content = (
    <>
      {item.active && (
        <span className="absolute left-0 top-1/2 h-6 w-1 -translate-y-1/2 rounded-r bg-primary" />
      )}
      <span className="relative shrink-0">
        <Icon className={cn("h-[18px] w-[18px] shrink-0", item.active && "text-primary")} />
        {item.dot && collapsed && <span aria-hidden className="absolute -right-0.5 -top-0.5 size-1.5 rounded-full bg-urgent" />}
      </span>
      {!collapsed && <span className="truncate">{item.label}</span>}
      {item.dot && !collapsed && <span aria-label="Unanswered RSVPs" className="ml-auto size-1.5 shrink-0 rounded-full bg-urgent" />}
    </>
  );

  const className = cn(
    "relative flex items-center gap-3 rounded-full py-2 text-sm transition-colors",
    collapsed ? "justify-center px-2" : indented ? "pl-8 pr-3" : "px-3",
    item.active
      ? "bg-sidebar-accent font-bold text-sidebar-accent-foreground"
      : "text-sidebar-foreground/80 hover:bg-secondary hover:text-sidebar-foreground active:bg-secondary/80",
  );

  if (item.to) {
    return (
      <Link to={item.to} {...(item.to.startsWith("/calendar") || item.to.startsWith("/tasks") ? { search: {}, "aria-label": item.label } : {})} title={item.label} className={className}>
        {content}
      </Link>
    );
  }
  return (
    <button type="button" title={item.label} className={cn(className, "w-full text-left")}>
      {content}
    </button>
  );
}

export function SideNav({
  collapsed,
  onToggle,
  showAdminDot = false,
}: {
  collapsed: boolean;
  onToggle: () => void;
  showAdminDot?: boolean;
}) {
  const [transactOpen, setTransactOpen] = useState(true);
  const [calendarOpen, setCalendarOpen] = useState(true);
  const [tasksOpen, setTasksOpen] = useState(true);
  const taskChildren = taskNavItems(useTasksData(), useActiveActor());
  const calendarDot = useCalendarDot();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const isActive = (to?: string) => !!to && (to === "/" ? pathname === "/" : pathname.startsWith(to));

  return (
    <aside
      className={cn(
        "sticky top-16 hidden h-[calc(100vh-4rem)] shrink-0 flex-col border-r border-sidebar-border bg-sidebar transition-[width] duration-200 md:flex",
        collapsed ? "w-[68px]" : "w-64",
      )}
    >
      <div className="flex-1 overflow-y-auto px-3 py-4">
        {!collapsed && (
          <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Ownership
          </p>
        )}
        <button
          type="button"
          title="Summit Realty Group"
          className={cn(
            "mt-2 flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-sidebar-foreground transition-colors hover:bg-secondary active:bg-secondary/80",
            collapsed && "justify-center px-2",
          )}
        >
          <SummitMark />
          {!collapsed && (
            <>
              <span className="truncate">Summit Realty Group</span>
              <ChevronDown className="ml-auto h-4 w-4 text-muted-foreground" />
            </>
          )}
        </button>

        <nav className="mt-4 space-y-1">
          {primaryItems.map((item) => item.to === "/calendar" ? (
            <div key={item.label}>
              <div className="relative">
              <Link to="/calendar" search={{}} onClick={() => setCalendarOpen(true)} title="Calendar" aria-label="Calendar"
                className={cn("relative flex h-auto w-full items-center gap-3 rounded-full px-3 py-2 text-sm font-medium text-sidebar-foreground/80 transition-colors hover:bg-secondary", collapsed && "justify-center px-2", pathname.startsWith("/calendar") && "text-sidebar-accent-foreground")}>
                {collapsed ? <ChevronDown className="h-[18px] w-[18px]" /> : <span>Calendar</span>}
                {calendarDot && (collapsed || !calendarOpen) && <span aria-label="Unanswered RSVPs" className="size-1.5 shrink-0 rounded-full bg-urgent" />}
              </Link>
              {!collapsed && <Button variant="ghost" size="icon" type="button" onClick={() => setCalendarOpen((v) => !v)} title={calendarOpen ? "Collapse Calendar" : "Expand Calendar"} aria-label={calendarOpen ? "Collapse Calendar" : "Expand Calendar"} aria-expanded={calendarOpen} className="absolute right-1 top-0.5 size-8 rounded-full text-sidebar-foreground/80">
                <ChevronDown className={cn("h-4 w-4 transition-transform", !calendarOpen && "-rotate-90")} />
              </Button>}
              </div>
              {calendarOpen && <div className="mt-1 space-y-1">
                <NavRow item={{ label: "My Calendar", icon: CalendarDays, to: "/calendar", active: pathname === "/calendar" }} collapsed={collapsed} indented />
                <NavRow item={{ label: "Events & Training", icon: Users, to: "/calendar/events", active: pathname.startsWith("/calendar/") && !pathname.startsWith("/calendar/resources") , dot: calendarDot && !collapsed }} collapsed={collapsed} indented />
                <NavRow item={{ label: "Reservations & Resources", icon: DoorOpen, to: "/calendar/resources", active: pathname === "/calendar/resources" }} collapsed={collapsed} indented />
              </div>}
            </div>
          ) : item.to === "/tasks" ? <div key={item.label}>
            <div className="relative">
              <Link to="/tasks" search={{}} onClick={() => setTasksOpen(true)} title="Tasks" aria-label="Tasks" className={cn("relative flex h-auto w-full items-center gap-3 rounded-full px-3 py-2 text-sm font-medium text-sidebar-foreground/80 transition-colors hover:bg-secondary", collapsed && "justify-center px-2", pathname.startsWith("/tasks") && "text-sidebar-accent-foreground")}>
                {collapsed ? <ChevronDown className="h-[18px] w-[18px]" /> : <span>Tasks</span>}
              </Link>
              {!collapsed && <Button variant="ghost" size="icon" type="button" onClick={() => setTasksOpen(v => !v)} title={tasksOpen ? "Collapse Tasks" : "Expand Tasks"} aria-label={tasksOpen ? "Collapse Tasks" : "Expand Tasks"} aria-expanded={tasksOpen} className="absolute right-1 top-0.5 size-8 rounded-full text-sidebar-foreground/80"><ChevronDown className={cn("h-4 w-4 transition-transform", !tasksOpen && "-rotate-90")} /></Button>}
            </div>
            {tasksOpen && <div className="mt-1 space-y-1">{taskChildren.map(child => <NavRow key={child.to} item={{ ...child, icon: child.to === "/tasks/department" ? Users : ListChecks, active: pathname === child.to }} collapsed={collapsed} indented />)}</div>}
          </div> : <NavRow key={item.label} item={{ ...item, active: isActive(item.to) }} collapsed={collapsed} />)}
        </nav>

        <div className="mt-4">
          <button
            type="button"
            onClick={() => setTransactOpen((v) => !v)}
            title="Transact"
            className={cn(
              "flex w-full items-center gap-3 rounded-full px-3 py-2 text-sm font-medium text-sidebar-foreground/80 transition-colors hover:bg-secondary",
              collapsed && "justify-center px-2",
            )}
          >
            {collapsed ? (
              <ChevronDown className="h-[18px] w-[18px]" />
            ) : (
              <>
                <span>Transact</span>
                <ChevronDown
                  className={cn(
                    "ml-auto h-4 w-4 transition-transform",
                    !transactOpen && "-rotate-90",
                  )}
                />
              </>
            )}
          </button>
          {transactOpen && (
            <div className="mt-1 space-y-1">
              {transactItems.map((item) => (
                <NavRow key={item.label} item={item} collapsed={collapsed} indented />
              ))}
            </div>
          )}
        </div>

        <div className="mt-6">
          {!collapsed ? (
            <p className="flex items-center gap-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Connected Apps
              {showAdminDot && (
                <span
                  aria-hidden
                  title="Pending admin items"
                  className="size-1.5 rounded-full bg-urgent"
                />
              )}
            </p>
          ) : (
            <div className="relative mx-auto h-px w-6 bg-sidebar-border">
              {showAdminDot && (
                <span className="absolute -top-1 right-0 size-1.5 rounded-full bg-urgent" />
              )}
            </div>
          )}
        </div>
      </div>

      <div className="space-y-2 border-t border-sidebar-border p-3">
        <button
          type="button"
          title="Quick Add"
          className={cn(
            "flex w-full items-center justify-center gap-2 rounded-full border border-primary/40 px-3 py-2 text-sm font-semibold text-primary transition-colors hover:bg-accent active:bg-accent/70",
          )}
        >
          <Plus className="h-4 w-4" />
          {!collapsed && <span>Quick Add</span>}
        </button>
        <button
          type="button"
          onClick={onToggle}
          className="flex w-full items-center justify-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
        >
          {collapsed ? (
            <ChevronRight className="h-4 w-4" />
          ) : (
            <>
              <ChevronLeft className="h-4 w-4" />
              <span>Collapse</span>
            </>
          )}
        </button>
      </div>
    </aside>
  );
}
