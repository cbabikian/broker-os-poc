import { Link } from "@tanstack/react-router";
import {
  Bell,
  Check,
  ChevronDown,
  HelpCircle,
  LogOut,
  Mountain,
  Plus,
  Search,
  Settings,
  User,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar } from "@/components/kit";
import { setActor } from "@/domain/actions";
import { ROLE_LABEL } from "@/domain/permissions";
import { useActor, useData } from "@/domain/store";
import { DemoPanel } from "./DemoPanel";
import { VersionSwitch } from "@/components/VersionSwitch";
import { TraceToggle } from "@/trace/TraceUI";

export function TopBar() {
  const actor = useActor();
  const data = useData();
  const openTasks = data.tasks.filter((t) => t.assigneeId === actor.id && !t.done).length;
  const personas = ["jordan", "priya", "marcus", "melissa", "farah", "agent-12", "agent-4", "agent-8"].map((id) =>
    data.people.find((p) => p.id === id)!,
  );

  return (
    <header className="sticky top-0 z-30 flex h-16 w-full items-center gap-3 border-b border-border bg-background/85 px-4 backdrop-blur md:px-6">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground md:hidden">
        <Mountain className="h-[18px] w-[18px]" />
      </span>

      <div className="hidden w-full max-w-md items-center lg:flex">
        <div className="relative w-full">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            placeholder="Search Foundation..."
            aria-label="Search Foundation"
            className="h-10 w-full rounded-full border border-border bg-surface/70 pl-9 pr-16 text-sm text-foreground outline-none placeholder:text-muted-foreground focus:border-ring focus:bg-surface focus:ring-2 focus:ring-ring/25"
          />
          <kbd className="absolute right-3 top-1/2 -translate-y-1/2 rounded border border-border bg-surface px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">
            ⌘K
          </kbd>
        </div>
      </div>

      <div className="ml-auto flex items-center gap-1 md:gap-2">
        <VersionSwitch />
        <TraceToggle />
        <DemoPanel />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button className="ml-1 hidden items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-sm transition-colors hover:bg-primary/90 sm:flex">
              <Plus className="h-4 w-4" /> New <ChevronDown className="h-4 w-4 opacity-80" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52">
            <DropdownMenuItem asChild>
              <Link to="/transactions" search={{}}>
                Transaction
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link to="/tasks" search={{ new: "1" }}>
                Task
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link to="/notices" search={{ compose: "1" }}>
                Notice
              </Link>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <button
          aria-label="Help"
          className="rounded-full p-2 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
        >
          <HelpCircle className="h-5 w-5" />
        </button>
        <Link
          to="/tasks"
          search={{}}
          aria-label={`${openTasks} open tasks`}
          className="relative rounded-full p-2 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
        >
          <Bell className="h-5 w-5" />
          {openTasks > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold text-destructive-foreground">
              {openTasks}
            </span>
          )}
        </Link>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button className="ml-1 flex items-center gap-2 rounded-full py-1 pl-1 pr-2 transition-colors hover:bg-secondary">
              <Avatar person={actor} size="md" />
              <span className="hidden text-left lg:block">
                <span className="block text-sm font-semibold leading-tight text-foreground">
                  {actor.name}
                </span>
                <span className="block text-[11px] leading-tight text-muted-foreground">
                  {ROLE_LABEL[actor.role]}
                </span>
              </span>
              <ChevronDown className="h-4 w-4 text-muted-foreground" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-60">
            <DropdownMenuLabel className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Switch persona (demo)
            </DropdownMenuLabel>
            {personas.map((p) => (
              <DropdownMenuItem key={p.id} onSelect={() => setActor(p.id)}>
                <span className="flex-1">
                  {p.name}
                  <span className="block text-xs text-muted-foreground">{ROLE_LABEL[p.role]}</span>
                </span>
                {p.id === actor.id && <Check className="size-4 text-primary" />}
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuItem>
              <User className="size-4" /> My Profile
            </DropdownMenuItem>
            <DropdownMenuItem>
              <Settings className="size-4" /> Settings
            </DropdownMenuItem>
            <DropdownMenuItem>
              <LogOut className="size-4" /> Sign Out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
