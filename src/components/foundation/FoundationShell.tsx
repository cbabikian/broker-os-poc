import { useState, type ReactNode } from "react";
import { TopBar } from "./TopBar";
import { SideNav } from "./SideNav";
import { AspenColumn } from "./AspenPanel";
import type { Role } from "@/lib/roles";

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

  return (
    <div className="min-h-screen bg-background">
      <TopBar role={role} onRoleChange={onRoleChange} />
      <div className="flex w-full">
        <SideNav
          collapsed={navCollapsed}
          onToggle={() => setNavCollapsed((v) => !v)}
          showAdminDot={role === "Admin"}
        />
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
  );
}
