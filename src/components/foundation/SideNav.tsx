import { usePolished } from "@/lib/polish";
import { personHas } from "@/domain/access";
import { useEffect, useState, type ElementType, type ReactNode } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import {
  Link2,
  MessagesSquare,
  GalleryHorizontal,
  ArrowLeftRight,
  BadgeDollarSign,
  BarChart3,
  Building2,
  CalendarDays,
  Check,
  ChevronDown,
  DoorOpen,
  Eye,
  Layers,
  UserCog,
  FileText,
  Heart,
  Home,
  LineChart,
  ListChecks,
  Megaphone,
  PanelLeftClose,
  PanelLeftOpen,
  PenTool,
  Rocket,
  ScrollText,
  Sparkles,
  Star,
  User,
  UserPlus,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { PLACEHOLDER_PREFIX } from "@/lib/navPages";
import { SummitMark } from "./SummitMark";
import { setClient } from "@/domain/actions";
import { brokerOSOn, can } from "@/domain/permissions";
import { useActor, useData, useSession } from "@/domain/store";
import { clientsFor } from "@/domain/lwa";
import { TraceTag } from "@/trace/TraceUI";

/*
 * Foundation OS left navigation, matched to the Helix 3 Foundation OS prototype
 * (design-system repo, helix-3/prototypes/foundation-os): logo + collapse toggle at
 * the top, ownership switcher, then Home, Aspen, Contacts, Tasks, Calendar,
 * Deal Tracker, Transact, Authentisign, Relationships, Analytics, Documents, and a
 * "Connected Tools" section. Collapsing keeps every entry on a fixed icon rail;
 * a group collapses to its own icon and links to its first child.
 *
 * Broker OS adds one licensed section ("Broker OS") and lights up
 * Transact > Reviews and Checklists. Everything else is enriched, not duplicated.
 */

type Leaf = { label: string; to: string; icon?: ElementType; dot?: boolean; exact?: boolean };
type Entry =
  | ({ kind: "item" } & Leaf & { icon: ElementType })
  | { kind: "group"; id: string; label: string; icon: ElementType; children: Leaf[]; dot?: boolean }
  | { kind: "section"; label: string; badge?: string };

const placeholder = (slug: string) => `${PLACEHOLDER_PREFIX}${slug}`;

const GROUPS_KEY = "foundation-sidebar-groups";
function readGroups(): Record<string, boolean> {
  try {
    return JSON.parse(localStorage.getItem(GROUPS_KEY) ?? "{}") as Record<string, boolean>;
  } catch {
    return {};
  }
}
function writeGroups(v: Record<string, boolean>) {
  try {
    localStorage.setItem(GROUPS_KEY, JSON.stringify(v));
  } catch {
    /* storage blocked: groups just aren't remembered */
  }
}

function useEntries(): Entry[] {
  const data = useData();
  const { client } = useSession();
  const actor = useActor();
  const brokerOS = brokerOSOn(data, client);
  const myOpenTasks = data.tasks.some(
    (t) =>
      t.assigneeId === actor.id && !t.done && (t.source === "review" || t.source === "onboarding"),
  );
  const pendingAcks = data.notices.some((n) => n.requireAck && !n.acks[actor.id]);

  const entries: Entry[] = [
    { kind: "item", label: "Home", icon: Home, to: "/", exact: true },
    { kind: "item", label: "Aspen", icon: Sparkles, to: placeholder("aspen") },
    { kind: "item", label: "Contacts", icon: User, to: placeholder("contacts") },
    { kind: "item", label: "Tasks", icon: ListChecks, to: "/tasks", dot: myOpenTasks },
    { kind: "item", label: "Calendar", icon: CalendarDays, to: "/calendar" },
    { kind: "item", label: "Deal Tracker", icon: Star, to: placeholder("deal-tracker") },
    {
      kind: "group",
      id: "transact",
      label: "Transact",
      icon: ArrowLeftRight,
      children: [
        { label: "Transactions", to: "/transactions" },
        ...(client !== "personal" && can(actor, "queue.view")
          ? [{ label: "Reviews", to: "/reviews" }]
          : []),
        { label: "Templates", to: placeholder("transact/templates") },
        ...(client !== "personal" && can(actor, "rules.manage")
          ? [{ label: "Checklists", to: "/checklists" }]
          : []),
      ],
    },
    // Phase 6 (person-products): a product area shows only for people who have that product.
    ...(personHas(data, actor.id, "authentisign") ? [{
      kind: "group" as const,
      id: "authentisign",
      label: "Authentisign",
      icon: PenTool,
      children: [
        { label: "Signings", to: placeholder("authentisign/signings") },
        { label: "Bulk Signings", to: placeholder("authentisign/bulk-signings") },
        { label: "Layouts", to: placeholder("authentisign/layouts") },
        { label: "Custom Messages", to: placeholder("authentisign/custom-messages") },
      ],
    }] : []),
    { kind: "item", label: "Relationships", icon: Heart, to: placeholder("relationships") },
    { kind: "item", label: "Analytics", icon: BarChart3, to: placeholder("analytics") },
    { kind: "item", label: "Documents", icon: FileText, to: placeholder("documents") },
  ];

  if (brokerOS) {
    entries.push(
      { kind: "section", label: "Broker OS" },
      { kind: "item", label: "Notices", icon: Megaphone, to: "/notices", dot: pendingAcks },
      ...(data.settings.community
        ? [{ kind: "item" as const, label: "Community", icon: MessagesSquare, to: "/community" }]
        : []),
      ...(can(actor, "stage.funding") || can(actor, "reports.view")
        ? [{ kind: "item" as const, label: "Payouts", icon: BadgeDollarSign, to: "/payouts" }]
        : []),
      ...(can(actor, "onboarding.manage") ||
      data.recruits.some((r) => r.personId === actor.id && r.status === "open")
        ? [{ kind: "item" as const, label: "Onboarding", icon: UserPlus, to: "/onboarding" }]
        : data.recruits.some((r) => r.personId === actor.id && r.status === "active")
          ? [{ kind: "item" as const, label: "My training", icon: UserPlus, to: "/onboarding" }]
          : []),
      { kind: "item", label: "Policies", icon: ScrollText, to: placeholder("broker-os/policies") },
      ...(can(actor, "promos.manage")
        ? [{ kind: "item" as const, label: "Home banners", icon: GalleryHorizontal, to: "/promos" }]
        : []),
      ...(can(actor, "reports.view") || can(actor, "queue.view")
        ? [{ kind: "item" as const, label: "Office Reports", icon: Building2, to: "/reports" }]
        : []),
    );
  }

  // Critic C5: a new agent before activation has a limited identity: no Transact or Authentisign
  // until setup grants the seats.
  if (data.recruits.some((r) => r.personId === actor.id && r.status === "open")) {
    const keep = new Set(["Home", "Tasks", "Calendar", "Onboarding", "Notices", "Policies"]);
    const limited = entries.filter(
      (e) => e.kind === "section" || (e.kind === "item" && keep.has(e.label)),
    );
    return limited;
  }

  // Phase 5: setting people up is a Platform job (not Broker OS): the broker, or an office manager for their office.
  if (can(actor, "users.manage"))
    entries.push(
      { kind: "section", label: "Administration" },
      { kind: "item", label: "Users", icon: UserCog, to: "/users" },
      ...(data.licenses.brokerOS ? [{ kind: "item" as const, label: "Integrations", icon: Link2, to: "/integrations" }] : []),
    );

  entries.push(
    { kind: "section", label: "Connected Tools" },
    { kind: "item", label: "zipForm", icon: ArrowLeftRight, to: placeholder("connected/zipform") },
    {
      kind: "item",
      label: "Broker Metrics",
      icon: LineChart,
      to: placeholder("connected/broker-metrics"),
    },
    { kind: "item", label: "Boost", icon: Rocket, to: placeholder("connected/boost") },
    { kind: "item", label: "Spacio", icon: DoorOpen, to: placeholder("connected/spacio") },
    { kind: "section", label: "Prototype" },
    { kind: "item", label: "Scenarios", icon: Sparkles, to: "/scenarios" },
    ...(data.access ? [{ kind: "item" as const, label: "Upgrade to Broker OS", icon: Rocket, to: "/upgrade" }] : []),
  );
  return entries;
}

function useIsActive() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  return (to: string, exact?: boolean) =>
    to === "/"
      ? pathname === "/"
      : exact
        ? pathname === to
        : pathname === to || pathname.startsWith(`${to}/`);
}

/** Router link for real and placeholder routes; placeholders go through the /p/$ splat route. */
function NavLink({
  to,
  className,
  title,
  children,
}: {
  to: string;
  className: string;
  title: string;
  children: ReactNode;
}) {
  if (to.startsWith(PLACEHOLDER_PREFIX)) {
    return (
      <Link
        to="/p/$"
        params={{ _splat: to.slice(PLACEHOLDER_PREFIX.length) }}
        title={title}
        className={className}
      >
        {children}
      </Link>
    );
  }
  return (
    // Real prototype routes keep their own search defaults (calendar/tasks reset filters).
    <Link
      to={to as "/"}
      search={{} as never}
      title={title}
      aria-label={title}
      className={className}
    >
      {children}
    </Link>
  );
}

// Helix sidebar-nav: 8px item radius, brand-pale selected state, brand text on hover, no accent bar.
const rowBase = "relative flex h-9 w-full items-center gap-3 rounded-lg text-sm transition-colors";
const rowIdle = "text-sidebar-foreground/85 hover:bg-secondary hover:text-primary";
const rowActive = "bg-[var(--nav-active)] font-semibold text-primary shadow-card";

function Dot({ label = "Needs attention" }: { label?: string }) {
  return <span aria-label={label} className="size-1.5 shrink-0 rounded-full bg-urgent" />;
}

function ItemRow({
  entry,
  isActive,
}: {
  entry: Extract<Entry, { kind: "item" }>;
  isActive: ReturnType<typeof useIsActive>;
}) {
  const Icon = entry.icon;
  const active = isActive(entry.to, entry.exact);
  return (
    <NavLink
      to={entry.to}
      title={entry.label}
      className={cn(rowBase, "px-3", active ? rowActive : rowIdle)}
    >
      <Icon className={cn("size-[18px] shrink-0", active && "text-primary")} />
      <span className="truncate">{entry.label}</span>
      {entry.dot && (
        <span className="ml-auto">
          <Dot />
        </span>
      )}
    </NavLink>
  );
}

function GroupRow({
  entry,
  open,
  onToggle,
  isActive,
}: {
  entry: Extract<Entry, { kind: "group" }>;
  open: boolean;
  onToggle: () => void;
  isActive: ReturnType<typeof useIsActive>;
}) {
  const Icon = entry.icon;
  const childActive = entry.children.some((c) => isActive(c.to, c.exact));
  return (
    <div>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        title={entry.label}
        className={cn(
          rowBase,
          "px-3",
          rowIdle,
          childActive && !open && "text-sidebar-accent-foreground",
        )}
      >
        <Icon className={cn("size-[18px] shrink-0", childActive && "text-primary")} />
        <span className="truncate font-medium">{entry.label}</span>
        {entry.dot && !open && <Dot />}
        <ChevronDown
          className={cn(
            "ml-auto size-4 text-muted-foreground transition-transform",
            !open && "-rotate-90",
          )}
        />
      </button>
      {open && (
        // Sub-items hang off a vertical rail running down from the group's icon.
        <div className="relative ml-[21px] mt-0.5 space-y-0.5 border-l border-border pl-3">
          {entry.children.map((c) => {
            const active = isActive(c.to, c.exact);
            return (
              <NavLink
                key={c.to}
                to={c.to}
                title={c.label}
                className={cn(rowBase, "h-8 px-3", active ? rowActive : rowIdle)}
              >
                <span className="truncate">{c.label}</span>
                {c.dot && (
                  <span className="ml-auto">
                    <Dot label="Unanswered RSVPs" />
                  </span>
                )}
              </NavLink>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** Icon-only rail: every entry keeps one fixed icon; groups link to their first child. */
function RailIcon({
  label,
  icon: Icon,
  to,
  active,
  dot,
}: {
  label: string;
  icon: ElementType;
  to: string;
  active: boolean;
  dot?: boolean | undefined;
}) {
  return (
    <NavLink
      to={to}
      title={label}
      className={cn(
        "relative mx-auto flex size-10 items-center justify-center rounded-lg transition-colors",
        active
          ? "bg-[var(--nav-active)] text-primary shadow-card"
          : "text-sidebar-foreground/75 hover:bg-secondary hover:text-sidebar-foreground",
      )}
    >
      <Icon className="size-[18px]" />
      {dot && (
        <span aria-hidden className="absolute right-2 top-2 size-1.5 rounded-full bg-urgent" />
      )}
    </NavLink>
  );
}

/**
 * Phase 5 (client-view-all): the client switcher. It used to open on one client ("Summit Realty Group") and hide
 * everything the other client owned, which read as transactions disappearing. It now opens on "View all" and
 * lists each client under it; a client the person no longer belongs to stays listed, greyed, with the date.
 */
function OwnershipSwitcher({ collapsed }: { collapsed: boolean }) {
  const { client } = useSession();
  const data = useData();
  const actor = useActor();
  const { rows: options, former } = clientsFor(data, actor);
  const current = options.find((o) => o.id === client) ?? options[0]!;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          title={`Showing: ${current.label}`}
          aria-label="Switch client"
          data-client={client}
          className={cn(
            "flex w-full items-center gap-2 rounded-xl text-left text-sm transition-colors hover:bg-secondary",
            collapsed ? "mx-auto size-10 justify-center" : "px-3 py-2",
          )}
        >
          {collapsed ? (
            <Eye className="size-[18px] text-sidebar-foreground/75" />
          ) : (
            <>
              {client === "all" ? (
                <Layers className="size-5 text-primary" />
              ) : client === "brokerage" ? (
                <SummitMark />
              ) : (
                <User className="size-5 text-muted-foreground" />
              )}
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium text-sidebar-foreground">
                  {current.label}
                </span>
                <span className="block truncate text-[11px] text-muted-foreground">
                  {client === "all" ? `${options.length - 1} clients` : current.sub}
                </span>
              </span>
              <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
            </>
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" side={collapsed ? "right" : "bottom"} className="w-72">
        <DropdownMenuLabel className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Show <TraceTag id="client-view-all" />
        </DropdownMenuLabel>
        {options.map((o, i) => (
          <div key={o.id}>
            {i === 1 && (
              <DropdownMenuLabel className="pt-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Your clients
              </DropdownMenuLabel>
            )}
            <DropdownMenuItem onSelect={() => setClient(o.id)} className="gap-2" data-client-option={o.id}>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{o.label}</span>
                <span className="block truncate text-xs text-muted-foreground">{o.sub}</span>
              </span>
              {o.id === client && <Check className="size-4 text-primary" />}
            </DropdownMenuItem>
          </div>
        ))}
        {former.map((f) => (
          <DropdownMenuItem key={f.name} disabled className="gap-2 opacity-70">
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{f.name}</span>
              <span className="block truncate text-xs text-muted-foreground">
                No longer a member since {f.endedAt.slice(0, 10)}
              </span>
            </span>
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link to="/account" className="text-xs text-muted-foreground">
            Your account and clients
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function SideNav({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  const polished = usePolished();
  // Polished view: no Prototype section, and the Broker OS section reads as part of the product.
  const all = useEntries();
  const cut = all.findIndex((e) => e.kind === "section" && e.label === "Prototype");
  const entries = !polished ? all : (cut < 0 ? all : all.slice(0, cut)).map((e) => (e.kind === "section" && e.label === "Broker OS" ? { ...e, label: "Brokerage" } : e));
  const isActive = useIsActive();
  const [groups, setGroups] = useState<Record<string, boolean>>({});
  useEffect(() => setGroups(readGroups()), []);
  const groupOpen = (id: string) => {
    const remembered = groups[id];
    if (remembered !== undefined) return remembered;
    const e = entries.find((x) => x.kind === "group" && x.id === id);
    return e?.kind === "group" ? e.children.some((c) => isActive(c.to, c.exact)) : false;
  };
  const toggleGroup = (id: string) =>
    setGroups((g) => {
      const next = { ...g, [id]: !groupOpen(id) };
      writeGroups(next);
      return next;
    });

  return (
    <aside
      className={cn(
        // One scroll container for the whole rail (logo, ownership, nav), so the scrollbar runs the full height.
        "helix-scroll sticky top-0 hidden h-screen shrink-0 flex-col overflow-y-auto border-r border-border bg-sidebar transition-[width] duration-200 md:flex",
        collapsed ? "w-[68px]" : "w-64",
      )}
    >
      {/* Logo row lines up with the 64px top bar. */}
      <div
        className={cn(
          "flex h-[68px] shrink-0 items-center",
          collapsed ? "justify-center" : "gap-2 px-4",
        )}
      >
        {!collapsed && (
          <Link to="/" className="flex min-w-0 items-center gap-2" title="Foundation home">
            <img src="/lonewolf-mark.svg" alt="" aria-hidden className="size-8 shrink-0" />
            <span className="truncate text-[17px] font-semibold tracking-tight text-foreground">
              Foundation
            </span>
          </Link>
        )}
        <button
          type="button"
          onClick={onToggle}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className={cn(
            "flex size-9 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground",
            !collapsed && "ml-auto",
          )}
        >
          {collapsed ? (
            <PanelLeftOpen className="size-[18px]" />
          ) : (
            <PanelLeftClose className="size-[18px]" />
          )}
        </button>
      </div>

      <div className={cn("flex-1 pb-4", collapsed ? "px-2" : "px-3")}>
        <OwnershipSwitcher collapsed={collapsed} />

        <nav
          className={cn("mt-3", collapsed ? "space-y-1" : "space-y-0.5")}
          aria-label="Foundation"
        >
          {entries.map((e) => {
            if (e.kind === "section") {
              return collapsed ? (
                <div key={e.label} className="mx-auto my-3 h-px w-6 bg-sidebar-border" />
              ) : (
                <p
                  key={e.label}
                  className="px-3 pb-1 pt-5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"
                >
                  {e.label}
                </p>
              );
            }
            if (collapsed) {
              const to = e.kind === "group" ? (e.children[0]?.to ?? "/") : e.to;
              const active =
                e.kind === "group"
                  ? e.children.some((c) => isActive(c.to, c.exact))
                  : isActive(e.to, e.exact);
              return (
                <RailIcon
                  key={e.label}
                  label={e.label}
                  icon={e.icon}
                  to={to}
                  active={active}
                  dot={e.dot}
                />
              );
            }
            return e.kind === "group" ? (
              <GroupRow
                key={e.id}
                entry={e}
                open={groupOpen(e.id)}
                onToggle={() => toggleGroup(e.id)}
                isActive={isActive}
              />
            ) : (
              <ItemRow key={e.label} entry={e} isActive={isActive} />
            );
          })}
        </nav>
      </div>
    </aside>
  );
}
