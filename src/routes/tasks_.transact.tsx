import { createFileRoute } from "@tanstack/react-router";
import { FoundationShell } from "@/components/foundation/FoundationShell";
import { useHomeRole } from "@/prd03/HomeStateProvider";
import { TransactRecordPage } from "@/prd03/tasks/TransactRecordPage";
export const Route = createFileRoute("/tasks_/transact")({
  validateSearch: (raw: Record<string, unknown>): { record?: string | undefined; returnTo?: string | undefined } => ({ record: typeof raw['record'] === "string" ? raw['record'] : undefined, ...(typeof raw['returnTo'] === "string" && raw['returnTo'].startsWith("/") && !raw['returnTo'].startsWith("//") ? { returnTo: raw['returnTo'].slice(0, 500) } : {}) }),
  head: () => ({ meta: [{ title: "Transaction record | Foundation Transact" }, { name: "description", content: "Review a task's related transaction at Summit Realty Group." }, { property: "og:title", content: "Transaction record | Foundation Transact" }, { property: "og:description", content: "Review a task's related transaction at Summit Realty Group." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Page,
});
function Page() { const [role, setRole] = useHomeRole(); return <FoundationShell role={role} onRoleChange={setRole}><TransactRecordPage /></FoundationShell>; }