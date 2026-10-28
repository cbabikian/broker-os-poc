import { createFileRoute, Link } from "@tanstack/react-router";
import { FoundationShell } from "@/components/foundation/FoundationShell";
import { Button } from "@/components/ui/button";
import { useHomeRole, useActingActor } from "@/prd03/HomeStateProvider";
import { useTasksData } from "@/prd03/tasks/store";
import { TaskDetail } from "@/prd03/tasks/TaskDetail";
import { taskReturn } from "@/prd03/tasks/detail";
import { useActiveActor, usePrd03Data } from "@/prd03/store";
import { can } from "@/prd03/permissions";
import { mayOverseeTask } from "@/prd03/tasks/oversight";
import { taskItem } from "@/prd03/tasks/selectors";
export const Route = createFileRoute("/tasks_/$taskId")({
  validateSearch: (raw: Record<string, unknown>): { from?: string | undefined } => ({ from: typeof raw['from'] === "string" ? raw['from'] : undefined }),
  head: () => ({ meta: [{ title: "Task detail | Foundation" }, { name: "description", content: "Responses, private comments and task history at Summit Realty Group." }, { property: "og:title", content: "Task detail | Foundation" }, { property: "og:description", content: "Review and respond to your Summit Realty Group tasks." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Page,
});
function Page() {
  const [role, setRole] = useHomeRole(), { taskId } = Route.useParams(), { from } = Route.useSearch(), back = taskReturn(from);
  const data = useTasksData(), actor = useActiveActor(), directory = usePrd03Data();
  const managerActor = useActingActor();
  const task = data.tasks.find(t => t.id === taskId && (can(actor, "view", taskItem(t, data, directory.people, actor)).allowed || mayOverseeTask(t, data, directory.people, managerActor).allowed));
  return <FoundationShell role={role} onRoleChange={setRole}><div className="mx-auto max-w-3xl space-y-5"><Button asChild variant="link" className="px-0"><Link to={back.path} search={back.search}>← Back to Tasks</Link></Button><h1 className="text-2xl font-bold">{task?.title ?? "Task"}</h1><TaskDetail taskId={taskId} oversight={Boolean(from && (new URL(from, "https://foundation.invalid").searchParams.get("scope") === "oversight" || new URL(from, "https://foundation.invalid").searchParams.get("department") === "all-view"))} /></div></FoundationShell>;
}