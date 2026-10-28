import { createFileRoute } from "@tanstack/react-router";
import { FoundationShell } from "@/components/foundation/FoundationShell";
import { useHomeRole } from "@/prd03/HomeStateProvider";
import { EventFormPage } from "@/prd03/calendar/EventForm";

const str = (v: unknown) => (typeof v === "string" && v ? v : undefined);

export const Route = createFileRoute("/calendar_/events/$eventId_/edit")({
  validateSearch: (s: Record<string, unknown>): { from?: string | undefined; date?: string | undefined } => ({ from: str(s["from"]), date: str(s["date"]) }),
  head: () => ({
    meta: [
      { title: "Edit event | Foundation Calendar" },
      { name: "description", content: "Edit an event on the Summit Realty Group calendar." },
      { property: "og:title", content: "Edit event | Foundation Calendar" },
      { property: "og:description", content: "Edit an event on the calendar." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: EditEventRoute,
});

function EditEventRoute() {
  const [role, setRole] = useHomeRole();
  const { eventId } = Route.useParams();
  const { from, date } = Route.useSearch();
  return (
    <FoundationShell role={role} onRoleChange={setRole}>
      <EventFormPage eventId={eventId} date={date} from={from} />
    </FoundationShell>
  );
}
