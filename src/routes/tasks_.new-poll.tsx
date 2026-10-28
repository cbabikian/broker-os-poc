import { createFileRoute } from "@tanstack/react-router";
import { FoundationShell } from "@/components/foundation/FoundationShell";
import { useHomeRole } from "@/prd03/HomeStateProvider";
import { TaskForm } from "@/prd03/tasks/TaskForm";
export const Route = createFileRoute("/tasks_/new-poll")({
  validateSearch: (raw: Record<string, unknown>): { from?: string } => (typeof raw['from'] === "string" ? { from: raw['from'] } : {}),
  head: () => ({ meta: [{ title: "New poll | Foundation Tasks" }, { name: "description", content: "Ask a quick question of an authorized audience at Summit Realty Group and see live results." }, { property: "og:title", content: "New poll | Foundation Tasks" }, { property: "og:description", content: "Create a Yes/No or multiple-choice poll with a response deadline." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Page,
});
function Page() { const [role, setRole] = useHomeRole(); return <FoundationShell role={role} onRoleChange={setRole}><TaskForm poll search={Route.useSearch()} /></FoundationShell>; }
