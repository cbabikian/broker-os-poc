import { loadPolished } from "@/lib/polish";
import { useEffect, useState, type ReactNode } from "react";
import { TopBar } from "./TopBar";
import { SideNav } from "./SideNav";
import { AspenColumn, AspenDock, useAspen } from "./AspenPanel";
import { useActor, useSession } from "@/domain/store";
import { cn } from "@/lib/utils";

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
  wide,
}: {
  children: ReactNode;
  aspen?: "column" | "pill";
  aspenExtras?: ReactNode;
  aspenTop?: ReactNode;
  /** Use the full content width (queues, side-by-side review). */
  wide?: boolean;
}) {
  const [navCollapsed, setNavCollapsed] = useState(false);
  const walking = Boolean(useSession().walk);
  const aspenOpen = useAspen().status === "open";
  const firstName = useActor().name.split(" ")[0];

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
      {/* Wide screens: the open Aspen panel docks on the right and the page gives up its width (Cloud CMA "push"). */}
      <div className={cn("flex min-w-0 flex-1 flex-col", aspenOpen && "lg:pr-[400px]")}>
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
          {aspen === "column" && <AspenColumn top={aspenTop}>{aspenExtras}</AspenColumn>}
        </div>
      </div>
      <AspenDock name={firstName} raised={walking} />
    </div>
  );
}
