import { useEffect, useState, type ReactNode } from "react";
import { TopBar } from "./TopBar";
import { SideNav } from "./SideNav";
import { AspenColumn } from "./AspenPanel";
import type { Role } from "@/lib/roles";

const NAV_KEY = "foundation-sidebar-collapsed";

/**
 * Foundation OS app shell (Helix 3 layout): a full-height left sidebar that owns the
 * logo and collapse toggle, and a content column with the top bar above the page and
 * the Aspen column.
 */
export function FoundationShell({
  children,
  aspenExtras,
  aspenBody,
  role = "Agent",
  onRoleChange,
}: {
  children: ReactNode;
  aspenExtras?: ReactNode;
  aspenBody?: ReactNode;
  role?: Role;
  onRoleChange?: (role: Role) => void;
}) {
  const [navCollapsed, setNavCollapsed] = useState(false);
  const [aspenOpen, setAspenOpen] = useState(false);

  // Remember the sidebar width across pages (each route mounts its own shell).
  useEffect(() => {
    try {
      const stored = localStorage.getItem(NAV_KEY);
      // No choice yet: start on the icon rail below desktop width, like the Helix prototype.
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
    <div className="flex min-h-screen w-full bg-background">
      <SideNav collapsed={navCollapsed} onToggle={toggleNav} showAdminDot={role === "Admin"} />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar role={role} onRoleChange={onRoleChange} />
        <div className="flex w-full flex-1">
          <main className="min-w-0 flex-1 px-4 py-6 md:px-6">{children}</main>
          <AspenColumn
            open={aspenOpen}
            onOpen={() => setAspenOpen(true)}
            onClose={() => setAspenOpen(false)}
            body={aspenBody}
          >
            {aspenExtras}
          </AspenColumn>
        </div>
      </div>
    </div>
  );
}
