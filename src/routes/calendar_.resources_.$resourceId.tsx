import { createFileRoute } from "@tanstack/react-router";
import { FoundationShell } from "@/components/foundation/FoundationShell";
import { useHomeRole } from "@/prd03/HomeStateProvider";
import { ResourceDetailPage } from "@/prd03/resources/ResourceDetailPage";
import { detailSearch } from "@/prd03/resources/availability";

export const Route = createFileRoute("/calendar_/resources_/$resourceId")({
  validateSearch: detailSearch,
  head: () => ({ meta: [
    { title: "Resource availability | Foundation" },
    { name: "description", content: "Resource availability, reservations, booking rules and shift coverage at Summit Realty Group." },
    { property: "og:title", content: "Resource availability | Foundation" },
    { property: "og:description", content: "Resource details, availability and reservations at Summit Realty Group." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex" },
  ] }),
  component: ResourceRoute,
});
function ResourceRoute() {
  const [role, setRole] = useHomeRole();
  return <FoundationShell role={role} onRoleChange={setRole}><ResourceDetailPage /></FoundationShell>;
}