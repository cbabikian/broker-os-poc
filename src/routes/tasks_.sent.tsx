import { createFileRoute } from "@tanstack/react-router";
import { FoundationShell } from "@/components/foundation/FoundationShell";
import { useHomeRole } from "@/prd03/HomeStateProvider";
import { TasksPage } from "@/prd03/tasks/TasksPage";
import { taskPageSearch } from "@/prd03/tasks/selectors";
export const Route = createFileRoute("/tasks_/sent")({
  validateSearch: taskPageSearch,
  head: () => ({ meta: [{ title: "Sent by Me | Foundation Tasks" }, { name: "description", content: "Tasks sent by Melissa Davis at Summit Realty Group." }, { property: "og:title", content: "Sent by Me | Foundation Tasks" }, { property: "og:description", content: "Recipients and response progress for your sent tasks." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Page,
});
function Page() { const [role, setRole] = useHomeRole(), search = Route.useSearch(), navigate = Route.useNavigate(); return <FoundationShell role={role} onRoleChange={setRole}><TasksPage view="sent" search={search} update={(patch, replace = true) => { void navigate({ search: prev => ({ ...prev, ...patch }), replace }); }} /></FoundationShell>; }