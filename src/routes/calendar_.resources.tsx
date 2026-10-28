import { createFileRoute } from "@tanstack/react-router";
import { FoundationShell } from "@/components/foundation/FoundationShell";
import { useHomeRole } from "@/prd03/HomeStateProvider";
import { ResourcesPage } from "@/prd03/resources/ResourcesPage";
import { resourceSearch } from "@/prd03/resources/hub";

export const Route = createFileRoute("/calendar_/resources")({
  validateSearch: resourceSearch,
  head: () => ({ meta: [
    { title: "Reservations & Resources | Foundation" },
    { name: "description", content: "Shared rooms, equipment and duty resources in your Summit Realty Group organizational view." },
    { property: "og:title", content: "Reservations & Resources | Foundation" },
    { property: "og:description", content: "Summit Realty Group resources by organizational view." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: ResourcesRoute,
});
function ResourcesRoute() {
  const [role, setRole] = useHomeRole();
  return <FoundationShell role={role} onRoleChange={setRole}><ResourcesPage /></FoundationShell>;
}