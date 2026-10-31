import { useNavigate, useRouterState } from "@tanstack/react-router";
import { cn } from "@/lib/utils";

/**
 * Flip between POC passes. First pass (Oct 28) is frozen under /v1 with its own demo data;
 * the second pass lives at the root. Shared by both shells so Melissa can compare a screen
 * side by side. Pages that only exist in one pass fall back to that pass's home.
 */
const V1_PAGES = [
  "tasks",
  "calendar",
  "transactions",
  "reviews",
  "checklists",
  "funding",
  "notices",
  "reports",
  "p",
];

export function VersionSwitch() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const navigate = useNavigate();
  const onV1 = pathname === "/v1" || pathname.startsWith("/v1/");

  const go = (target: "v1" | "v2") => {
    if ((target === "v1") === onV1) return;
    let to: string;
    if (target === "v1") {
      const first = pathname.split("/")[1] ?? "";
      to = V1_PAGES.includes(first) ? `/v1${pathname}` : "/v1";
    } else {
      to = pathname.replace(/^\/v1/, "") || "/";
    }
    void navigate({ to: to as "/" });
  };

  return (
    <div
      role="group"
      aria-label="POC version"
      className="hidden items-center rounded-full border border-border bg-surface p-0.5 text-xs font-semibold md:flex"
    >
      {(
        [
          ["v1", "First pass"],
          ["v2", "Second pass"],
        ] as const
      ).map(([v, label]) => {
        const on = (v === "v1") === onV1;
        return (
          <button
            key={v}
            type="button"
            aria-pressed={on}
            onClick={() => go(v)}
            title={
              v === "v1"
                ? "POC first pass, Oct 28: frozen, with its own demo data (deal numbers differ)"
                : "POC second pass, Oct 31"
            }
            className={cn(
              "whitespace-nowrap rounded-full px-3 py-1 transition-colors",
              on ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}
