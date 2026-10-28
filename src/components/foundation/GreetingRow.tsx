import { ChevronDown, Settings } from "lucide-react";
import { toast } from "sonner";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { Office } from "@/lib/offices";
import { useAuthorizedContexts, useViewingContext } from "@/prd03/HomeStateProvider";

function greetingForHour(hour: number) {
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

const DEFAULT_OFFICE: Office = { id: "austin", name: "Austin Central Office" };

export function GreetingRow({
  office = DEFAULT_OFFICE,
  onContextChange,
}: {
  office?: Office;
  /** Called with the selected organizational unit id. */
  onContextChange: (unitId: string) => void;
}) {
  const greeting = greetingForHour(new Date().getHours());
  const contexts = useAuthorizedContexts();
  const [contextId] = useViewingContext();

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 sm:flex sm:flex-wrap sm:justify-between">
      <div className="min-w-0">
        <h2 className="truncate text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          {greeting}, Melissa! <span aria-hidden="true">👋</span>
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Wednesday, September 2 ·{" "}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="inline-flex items-center gap-1 rounded-md px-1 -mx-1 font-medium text-foreground transition-colors hover:bg-secondary"
              >
                {office.name}
                <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              {contexts.map((c) => (
                <DropdownMenuItem
                  key={c.unit.id}
                  onSelect={() => onContextChange(c.unit.id)}
                  style={{ paddingLeft: `${0.5 + c.depth * 1}rem` }}
                >
                  <span className="flex flex-col">
                    <span>{c.unit.name}</span>
                    <span className="text-[11px] text-muted-foreground">{c.levelLabel}</span>
                  </span>
                  {c.unit.id === contextId && <span className="ml-auto pl-3 text-xs text-muted-foreground">Current</span>}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </p>
      </div>

      <button
        type="button"
        onClick={() => toast("Dashboard customization coming soon")}
        className="inline-flex shrink-0 items-center gap-2 rounded-full border border-border bg-card px-4 py-2 text-sm font-semibold text-foreground shadow-card transition-colors hover:bg-secondary"
      >
        <Settings className="h-4 w-4 text-muted-foreground" />
        Customize
      </button>
    </div>
  );
}
