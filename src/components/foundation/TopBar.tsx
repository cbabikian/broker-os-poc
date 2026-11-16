import { AspenTopButton } from "./AspenPanel";
import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { cn } from "@/lib/utils";
import {
  Bell,
  Check,
  ChevronDown,
  HelpCircle,
  LogOut,
  Moon,
  Plus,
  Search,
  Settings,
  Sun,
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
import { lwaSignOut, setActor } from "@/domain/actions";
import { ROLE_LABEL } from "@/domain/permissions";
import { useActor, useData } from "@/domain/store";
import { DemoPanel } from "./DemoPanel";

const THEME_KEY = "foundation-theme";

export function TopBar() {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  // Just for fun: a light / dark switch, remembered in this browser. Dark uses the Helix 3 dark tokens.
  const [dark, setDark] = useState(false);
  useEffect(() => {
    let saved = false;
    try {
      saved = localStorage.getItem(THEME_KEY) === "dark";
    } catch {
      /* storage blocked: the theme just isn't remembered */
    }
    setDark(saved);
    document.documentElement.classList.toggle("dark", saved);
  }, []);
  const toggleDark = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem(THEME_KEY, next ? "dark" : "light");
    } catch {
      /* not remembered */
    }
  };
  const actor = useActor();
  const data = useData();
  const openTasks = data.tasks.filter((t) => t.assigneeId === actor.id && !t.done).length;
  const personas = [
    "jordan",
    "priya",
    "marcus",
    "melissa",
    "farah",
    "agent-12",
    "agent-4",
    "agent-8",
  ].map((id) => data.people.find((p) => p.id === id)!);

  return (
    <header
      className={cn(
        "sticky top-0 z-30 flex h-[68px] w-full items-center gap-3 px-4 transition-[background-color,backdrop-filter] duration-200 md:px-8",
        // At the top of the page the bar is part of the canvas; glass only once content is under it.
        scrolled ? "bg-[var(--glass)] backdrop-blur-md" : "bg-transparent",
      )}
    >
      <img src="/lonewolf-mark.svg" alt="" aria-hidden className="size-8 shrink-0 md:hidden" />

      <div className="hidden w-full max-w-md items-center lg:flex">
        <div className="relative w-full">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            placeholder="Search Foundation..."
            aria-label="Search Foundation"
            className="h-10 w-full rounded-full border border-transparent bg-card pl-9 pr-16 text-sm text-foreground shadow-card outline-none placeholder:text-muted-foreground focus:border-ring focus:ring-2 focus:ring-ring/20"
          />
          <kbd className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md bg-secondary px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">
            ⌘K
          </kbd>
        </div>
      </div>

      <div className="ml-auto flex items-center gap-1 md:gap-2">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button className="ml-1 hidden items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/85 sm:flex">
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
        <Link to="/broker-os" className="hidden rounded-full border border-border px-3 py-2 text-xs font-semibold text-muted-foreground hover:bg-secondary lg:inline-flex" data-testid="story-link" data-proto>
          Broker OS story
        </Link>
        <span data-polished-only data-testid="prototype-mark" title="This is a prototype on fictional data. Open the flask to leave the polished view." className="rounded-full border border-border px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Prototype</span>
        <DemoPanel />
        <AspenTopButton />
        <button
          type="button"
          onClick={toggleDark}
          aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
          aria-pressed={dark}
          title={dark ? "Light mode" : "Dark mode"}
          className="rounded-full p-2 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
        >
          {dark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
        </button>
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
            <DropdownMenuItem asChild>
              <Link to="/account">
                <User className="size-4" /> Account and sign-in
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem>
              <Settings className="size-4" /> Settings
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link to="/lwa" search={{ flow: "signin" }} onClick={() => lwaSignOut()}>
                <LogOut className="size-4" /> Sign Out
              </Link>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
