import { createFileRoute } from "@tanstack/react-router";
import { FoundationShell } from "@/components/foundation/FoundationShell";
import { useHomeRole } from "@/prd03/HomeStateProvider";
import { EventPage } from "@/prd03/calendar/EventPage";

const str = (v: unknown) => (typeof v === "string" && v ? v : undefined);

/** Standalone page (calendar_ = not nested in the Calendar layout). */
export const Route = createFileRoute("/calendar_/events/$eventId")({
  validateSearch: (s: Record<string, unknown>): { date?: string | undefined; from?: string | undefined } => ({ date: str(s["date"]), from: str(s["from"]) }),
  head: () => ({
    meta: [
      { title: "Event | Foundation Calendar" },
      { name: "description", content: "Event details, RSVP and add-to-calendar for Summit Realty Group events." },
      { property: "og:title", content: "Event | Foundation Calendar" },
      { property: "og:description", content: "Event details, RSVP and add-to-calendar." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: EventRoute,
});

function EventRoute() {
  const [role, setRole] = useHomeRole();
  const { eventId } = Route.useParams();
  const { date, from } = Route.useSearch();
  return (
    <FoundationShell role={role} onRoleChange={setRole}>
      <EventPage eventId={eventId} date={date} from={from} />
    </FoundationShell>
  );
}
