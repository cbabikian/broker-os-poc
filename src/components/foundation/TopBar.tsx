import {
  Check,
  ChevronDown,
  HelpCircle,
  LogOut,
  MessageSquare,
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
import { NotificationsBell } from "./NotificationsBell";
import { ROLES, type Role } from "@/lib/roles";

function Badge({ count }: { count: number }) {
  return (
    <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold leading-none text-destructive-foreground">
      {count}
    </span>
  );
}

export function TopBar({
  role = "Agent",
  onRoleChange,
}: {
  role?: Role;
  onRoleChange?: ((role: Role) => void) | undefined;
} = {}) {
  return (
    <header className="sticky top-0 z-30 flex h-16 w-full items-center gap-4 border-b border-border bg-background/85 px-4 backdrop-blur md:px-6">
      {/* The logo lives in the sidebar on md+; small screens keep a compact mark here. */}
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
            className="h-10 w-full rounded-full border border-border bg-secondary/60 pl-9 pr-16 text-sm text-foreground outline-none placeholder:text-muted-foreground focus:border-ring focus:bg-surface focus:ring-2 focus:ring-ring/25"
          />
          <kbd className="absolute right-3 top-1/2 -translate-y-1/2 rounded border border-border bg-surface px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">
            ⌘K
          </kbd>
        </div>
      </div>

      <div className="ml-auto flex items-center gap-1 md:gap-2">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button className="mr-1 hidden items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-sm transition-colors hover:bg-primary/90 sm:flex">
              <Plus className="h-4 w-4" /> New <ChevronDown className="h-4 w-4 opacity-80" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52">
            <DropdownMenuItem>Transaction</DropdownMenuItem>
            <DropdownMenuItem>Contact</DropdownMenuItem>
            <DropdownMenuItem>Task</DropdownMenuItem>
            <DropdownMenuItem>Event</DropdownMenuItem>
            <DropdownMenuItem>Signing</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <button
          aria-label="Help"
          className="rounded-full p-2 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
        >
          <HelpCircle className="h-5 w-5" />
        </button>
        <NotificationsBell badge={(n) => <Badge count={n} />} />
        <button
          aria-label="Messages"
          className="relative rounded-full p-2 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
        >
          <MessageSquare className="h-5 w-5" />
          <Badge count={3} />
        </button>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button className="ml-1 flex items-center gap-2 rounded-full py-1 pl-1 pr-2 transition-colors hover:bg-secondary active:bg-secondary/80">
              <img
                src="/__l5e/assets-v1/1992fc0a-cbe8-4dd8-9662-5cc77a3dbe78/melissa-avatar.png"
                alt="Melissa Davis"
                className="h-9 w-9 rounded-full object-cover"
              />
              <span className="hidden text-left lg:block">
                <span className="block text-sm font-bold leading-tight text-foreground">
                  Melissa Davis
                </span>
                <span className="block text-[11px] leading-tight text-muted-foreground">
                  Viewing as {role}
                </span>
              </span>
              <ChevronDown className="h-4 w-4 text-muted-foreground" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Viewing as:
            </DropdownMenuLabel>
            {ROLES.map((r) => (
              <DropdownMenuItem
                key={r}
                onSelect={() => onRoleChange?.(r)}
                className={role === r ? "font-semibold text-primary" : ""}
              >
                {r}
                {role === r && <Check className="ml-auto size-4" />}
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
