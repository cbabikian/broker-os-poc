import { createFileRoute } from "@tanstack/react-router";
import { FoundationShell } from "@/components/foundation/FoundationShell";
import { useHomeRole } from "@/prd03/HomeStateProvider";
import { CalendarPage } from "@/prd03/calendar/CalendarPage";
import { validateCalendarSearch } from "@/prd03/calendar/search";

export const Route = createFileRoute("/calendar_/events_")({
  validateSearch: validateCalendarSearch,
  head: () => ({ meta: [
    { title: "Events & Training | Foundation" },
    { name: "description", content: "Discover and register for Summit Realty Group events and training in your organizational view." },
    { property: "og:title", content: "Events & Training | Foundation" },
    { property: "og:description", content: "Brokerage events, training, registration and event management." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: EventsRoute,
});
function EventsRoute() {
  const [role, setRole] = useHomeRole();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return <FoundationShell role={role} onRoleChange={setRole}><CalendarPage mode="discovery" search={search} update={(patch, replace) => navigate({ search: (prev) => ({ ...prev, ...patch }), replace: !!replace })} /></FoundationShell>;
}