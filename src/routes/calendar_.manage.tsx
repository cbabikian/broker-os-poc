import { createFileRoute } from "@tanstack/react-router";
import { FoundationShell } from "@/components/foundation/FoundationShell";
import { useHomeRole } from "@/prd03/HomeStateProvider";
import { ManagePage, type ManageSearch } from "@/prd03/calendar/ManagePage";

const str = (v: unknown) => (typeof v === "string" && v ? v : undefined);
const TABS = ["upcoming", "drafts", "past", "cancelled"];

/** Standalone page (calendar_ = not nested in the Calendar layout). */
export const Route = createFileRoute("/calendar_/manage")({
  validateSearch: (s: Record<string, unknown>): ManageSearch => ({
    tab: TABS.includes(s["tab"] as string) ? (s["tab"] as ManageSearch["tab"]) : undefined,
    q: str(s["q"]), cat: str(s["cat"]), owner: str(s["owner"]),
    from: str(s["from"]), to: str(s["to"]), status: str(s["status"]),
    sort: str(s["sort"]), dir: s["dir"] === "desc" ? "desc" : undefined,
    n: typeof s["n"] === "number" ? (s["n"] as number) : Number(s["n"]) > 0 ? Number(s["n"]) : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Manage events | Foundation Calendar" },
      { name: "description", content: "Office and brokerage admins manage drafts, RSVPs, reminders and room clashes for Summit Realty Group events." },
      { property: "og:title", content: "Manage events | Foundation Calendar" },
      { property: "og:description", content: "One place for admins to manage events, reminders and drafts." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ManageRoute,
});

function ManageRoute() {
  const [role, setRole] = useHomeRole();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <FoundationShell role={role} onRoleChange={setRole}>
      <ManagePage search={search} update={(patch) => navigate({ search: (prev) => ({ ...prev, ...patch }) })} />
    </FoundationShell>
  );
}
