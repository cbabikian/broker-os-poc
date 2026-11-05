import { useNavigate, useRouterState } from "@tanstack/react-router";
import { cn } from "@/lib/utils";

/**
 * Flip between POC phases. Phase 1 (Oct 28) is frozen under /v1, phase 2 (Oct 31) under /v2 and
 * phase 3 (Nov 2, plus the Nov 5 relevance trace) under /v3, each with its own demo data; phase 4 is
 * built at the root. Shared by every shell so a
 * screen can be compared across phases. Pages that don't exist in a phase fall back to its home.
 */
const PAGES: Record<"v1" | "v2" | "v3", string[]> = {
  v1: [
    "tasks",
    "calendar",
    "transactions",
    "reviews",
    "checklists",
    "funding",
    "notices",
    "reports",
    "p",
  ],
  v2: [
    "tasks",
    "calendar",
    "transactions",
    "reviews",
    "checklists",
    "funding",
    "notices",
    "reports",
    "onboarding",
    "promos",
    "trace",
    "p",
  ],
  v3: [
    "tasks",
    "calendar",
    "transactions",
    "reviews",
    "checklists",
    "funding",
    "notices",
    "reports",
    "onboarding",
    "promos",
    "community",
    "trace",
    "p",
  ],
};

type Phase = "v1" | "v2" | "v3" | "v4";
const LABEL: Record<Phase, [string, string]> = {
  v1: ["Phase 1", "First pass, Oct 28: frozen, with its own demo data (deal numbers differ)"],
  v2: ["Phase 2", "Second pass + phase 2, Oct 31: frozen, with its own demo data"],
  v3: ["Phase 3", "Third pass, Nov 2 (+ relevance trace, Nov 5): frozen, with its own demo data"],
  v4: ["Phase 4", "Phase 4, in progress: starts as a copy of phase 3"],
};

export function VersionSwitch() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const navigate = useNavigate();
  const m = /^\/(v[123])(?=\/|$)/.exec(pathname);
  const current: Phase = m ? (m[1] as Phase) : "v4";

  const go = (target: Phase) => {
    if (target === current) return;
    const bare = pathname.replace(/^\/v[123](?=\/|$)/, "") || "/";
    const first = bare.split("/")[1] ?? "";
    const to =
      target === "v4"
        ? bare
        : PAGES[target].includes(first)
          ? `/${target}${bare === "/" ? "" : bare}`
          : `/${target}`;
    void navigate({ to: to as "/" });
  };

  return (
    <div
      role="group"
      aria-label="POC phase"
      className="hidden items-center rounded-full border border-border bg-surface p-0.5 text-xs font-semibold md:flex"
    >
      {(["v1", "v2", "v3", "v4"] as Phase[]).map((v) => {
        const on = v === current;
        return (
          <button
            key={v}
            type="button"
            aria-pressed={on}
            onClick={() => go(v)}
            title={LABEL[v][1]}
            className={cn(
              "whitespace-nowrap rounded-full px-3 py-1 transition-colors",
              on ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {LABEL[v][0]}
          </button>
        );
      })}
    </div>
  );
}
