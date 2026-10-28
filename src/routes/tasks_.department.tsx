import { createFileRoute } from "@tanstack/react-router";
import { FoundationShell } from "@/components/foundation/FoundationShell";
import { useHomeRole } from "@/prd03/HomeStateProvider";
import { TasksPage } from "@/prd03/tasks/TasksPage";
import { taskPageSearch } from "@/prd03/tasks/selectors";
export const Route = createFileRoute("/tasks_/department")({
  validateSearch: taskPageSearch,
  head: () => ({ meta: [{ title: "Department Tasks | Foundation" }, { name: "description", content: "Department queues and sent tasks at Summit Realty Group." }, { property: "og:title", content: "Department Tasks | Foundation" }, { property: "og:description", content: "Office Management and Training department tasks and ownership." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Page,
});
function Page() { const [role, setRole] = useHomeRole(), search = Route.useSearch(), navigate = Route.useNavigate(); return <FoundationShell role={role} onRoleChange={setRole}><TasksPage view="department" search={search} update={(patch, replace = true) => { void navigate({ search: prev => ({ ...prev, ...patch }), replace }); }} /></FoundationShell>; }