import { useNavigate, useRouterState } from "@tanstack/react-router";
import { cn } from "@/lib/utils";

/**
 * Flip between POC phases. Phase 1 (Oct 28) is frozen under /v1 and phase 2 (Oct 31) under /v2,
 * each with its own demo data; phase 3 (Nov 2) lives at the root. Shared by every shell so a
 * screen can be compared across phases. Pages that don't exist in a phase fall back to its home.
 */
const PAGES: Record<"v1" | "v2", string[]> = {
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
};

type Phase = "v1" | "v2" | "v3";
const LABEL: Record<Phase, [string, string]> = {
  v1: ["Phase 1", "First pass, Oct 28: frozen, with its own demo data (deal numbers differ)"],
  v2: ["Phase 2", "Second pass + phase 2, Oct 31: frozen, with its own demo data"],
  v3: ["Phase 3", "Third pass, Nov 2: the current prototype"],
};

export function VersionSwitch() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const navigate = useNavigate();
  const current: Phase = /^\/v1(\/|$)/.test(pathname)
    ? "v1"
    : /^\/v2(\/|$)/.test(pathname)
      ? "v2"
      : "v3";

  const go = (target: Phase) => {
    if (target === current) return;
    const bare = pathname.replace(/^\/v[12](?=\/|$)/, "") || "/";
    const first = bare.split("/")[1] ?? "";
    const to =
      target === "v3"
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
      {(["v1", "v2", "v3"] as Phase[]).map((v) => {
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
