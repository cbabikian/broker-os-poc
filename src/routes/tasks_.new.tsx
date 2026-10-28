import { createFileRoute } from "@tanstack/react-router";
import { FoundationShell } from "@/components/foundation/FoundationShell";
import { useHomeRole } from "@/prd03/HomeStateProvider";
import { TaskForm } from "@/prd03/tasks/TaskForm";
export const Route = createFileRoute("/tasks_/new")({
  validateSearch: (raw: Record<string,unknown>): { from?: string; recipient?: string; title?: string; transaction?: string } => ({ ...(typeof raw['transaction']==="string"?{transaction:raw['transaction'].slice(0,100)}:{}), ...(typeof raw['from']==="string"?{from:raw['from']}:{}), ...(typeof raw['recipient']==="string"?{recipient:raw['recipient']}:{}), ...(typeof raw['title']==="string"?{title:raw['title']}: {}) }),
  head: () => ({ meta: [{ title: "New task | Foundation Tasks" }, { name: "description", content: "Create a personal task or send a request to authorized people and departments at Summit Realty Group." }, { property: "og:title", content: "New task | Foundation Tasks" }, { property: "og:description", content: "Choose recipients, response format and due date for a new Foundation task." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Page,
});
function Page() { const [role,setRole]=useHomeRole(); return <FoundationShell role={role} onRoleChange={setRole}><TaskForm search={Route.useSearch()} /></FoundationShell>; }