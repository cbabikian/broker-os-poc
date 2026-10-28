import { createFileRoute } from "@tanstack/react-router";
import { FoundationShell } from "@/components/foundation/FoundationShell";
import { useHomeRole } from "@/prd03/HomeStateProvider";
import { EventFormPage } from "@/prd03/calendar/EventForm";

const str = (v: unknown) => (typeof v === "string" && v ? v : undefined);

export const Route = createFileRoute("/calendar_/events/new")({
  validateSearch: (s: Record<string, unknown>): { date?: string | undefined; time?: string | undefined; from?: string | undefined; duplicate?: string | undefined; aspen?: boolean | undefined; personal?: boolean | undefined } =>
    ({ personal: s["personal"] === true || s["personal"] === "true" || s["personal"] === "1" ? true : undefined, date: str(s["date"]), time: str(s["time"]), from: str(s["from"]), duplicate: str(s["duplicate"]), aspen: s["aspen"] === true || s["aspen"] === "1" || s["aspen"] === 1 ? true : undefined }),
  head: () => ({
    meta: [
      { title: "New event | Foundation Calendar" },
      { name: "description", content: "Create a personal or office event on the Summit Realty Group calendar." },
      { property: "og:title", content: "New event | Foundation Calendar" },
      { property: "og:description", content: "Create a personal or office event." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: NewEventRoute,
});

function NewEventRoute() {
  const [role, setRole] = useHomeRole();
  const { date, time, from, duplicate, aspen, personal } = Route.useSearch();
  return (
    <FoundationShell role={role} onRoleChange={setRole}>
      <EventFormPage date={date} time={time} from={from} duplicateOf={duplicate} aspen={aspen} personal={personal} />
    </FoundationShell>
  );
}
