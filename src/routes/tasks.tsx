import { createFileRoute } from "@tanstack/react-router";
import { FoundationShell } from "@/components/foundation/FoundationShell";
import { useHomeRole } from "@/prd03/HomeStateProvider";
import { TasksPage as UnifiedTasksPage } from "@/prd03/tasks/TasksPage";
import { taskPageSearch } from "@/prd03/tasks/selectors";

export const Route = createFileRoute("/tasks")({
  validateSearch: taskPageSearch,
  head: () => ({
    meta: [
      { title: "My Tasks | Foundation" },
      { name: "description", content: "Your tasks and assignments at Summit Realty Group." },
      { property: "og:title", content: "My Tasks | Foundation" },
      { property: "og:description", content: "Your tasks and assignments at Summit Realty Group." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: TasksPage,
});

function TasksPage() {
  const [role, setRole] = useHomeRole();
  const search = Route.useSearch(), navigate = Route.useNavigate();
  return (
    <FoundationShell role={role} onRoleChange={setRole}>
      <UnifiedTasksPage view="my" search={search} update={(patch, replace = true) => { void navigate({ search: prev => ({ ...prev, ...patch }), replace }); }} />
    </FoundationShell>
  );
}
