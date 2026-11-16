import { loadPolished } from "@/lib/polish";
import { useEffect, useState, type ReactNode } from "react";
import { Sparkles } from "lucide-react";
import { TopBar } from "./TopBar";
import { SideNav } from "./SideNav";
import { AspenColumn } from "./AspenPanel";
import { useSession } from "@/domain/store";

const NAV_KEY = "foundation-sidebar-collapsed";

/**
 * Foundation OS app shell (Helix 3 layout): full-height sidebar with logo + collapse
 * toggle, and a content column with the top bar. Home docks Aspen as a column; work
 * pages (queue, record, review) get the full width and Aspen as a floating pill.
 */
export function FoundationShell({
  children,
  aspen = "pill",
  aspenExtras,
  aspenTop,
  aspenBody,
  wide,
}: {
  children: ReactNode;
  aspen?: "column" | "pill";
  aspenExtras?: ReactNode;
  aspenTop?: ReactNode;
  aspenBody?: ReactNode;
  /** Use the full content width (queues, side-by-side review). */
  wide?: boolean;
}) {
  const [navCollapsed, setNavCollapsed] = useState(false);
  const walking = Boolean(useSession().walk);
  const [aspenOpen, setAspenOpen] = useState(false);

  useEffect(() => loadPolished(), []);
  useEffect(() => {
    try {
      const stored = localStorage.getItem(NAV_KEY);
      setNavCollapsed(stored === null ? window.innerWidth < 1200 : stored === "1");
    } catch {
      /* storage blocked */
    }
  }, []);
  const toggleNav = () =>
    setNavCollapsed((v) => {
      try {
        localStorage.setItem(NAV_KEY, v ? "0" : "1");
      } catch {
        /* storage blocked */
      }
      return !v;
    });

  return (
    <div className={walking ? "flex min-h-screen w-full pb-44 md:pb-32" : "flex min-h-screen w-full"}>
      <SideNav collapsed={navCollapsed} onToggle={toggleNav} />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar />
        <div className="flex w-full flex-1">
          <main
            className={
              wide
                ? "min-w-0 flex-1 px-4 py-6 md:px-8 md:py-8"
                : "min-w-0 flex-1 px-4 py-6 md:px-10 md:py-8"
            }
          >
            <div className={wide ? "" : "mx-auto max-w-6xl"}>{children}</div>
          </main>
          {aspen === "column" && (
            <AspenColumn
              open={aspenOpen}
              onOpen={() => setAspenOpen(true)}
              onClose={() => setAspenOpen(false)}
              body={aspenBody}
              top={aspenTop}
            >
              {aspenExtras}
            </AspenColumn>
          )}
        </div>
      </div>
      {aspen === "pill" && (
        <button
          type="button"
          className="fixed bottom-5 right-5 z-20 flex items-center gap-2 rounded-full bg-surface px-4 py-2.5 text-sm font-semibold shadow-[var(--shadow-raised)] hover:bg-accent"
          title="Aspen (not part of this POC)"
        >
          <Sparkles className="size-4 text-primary" /> Ask Aspen
        </button>
      )}
    </div>
  );
}
