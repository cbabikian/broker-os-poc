import { createFileRoute } from "@tanstack/react-router";
import { FoundationShell } from "@/components/foundation/FoundationShell";
import { useHomeRole } from "@/prd03/HomeStateProvider";
import { CalendarPage, type CalSearch, VIEWS } from "@/prd03/calendar/CalendarPage";

import { validateCalendarSearch } from "@/prd03/calendar/search";

export const Route = createFileRoute("/calendar")({
  validateSearch: validateCalendarSearch,
  head: () => ({
    meta: [
      { title: "My Calendar | Foundation" },
      { name: "description", content: "Your consolidated personal schedule, attendance and invitations at Summit Realty Group." },
      { property: "og:title", content: "My Calendar | Foundation" },
      { property: "og:description", content: "Brokerage, office, training and personal events in one calendar." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CalendarRoute,
});

function CalendarRoute() {
  const [role, setRole] = useHomeRole();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <FoundationShell role={role} onRoleChange={setRole}>
      <CalendarPage
        search={search}
        update={(patch, replace) => navigate({ search: (prev) => ({ ...prev, ...patch }), replace: !!replace })}
      />
    </FoundationShell>
  );
}
