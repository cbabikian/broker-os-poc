import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useActingActor } from "../HomeStateProvider";
import { useResourcesData } from "./store";
import { ResourceForm } from "./ResourceForm";
import { ResourceRulesEditor } from "./ResourceRulesEditor";
import { mayEditRules } from "./rules";

/** Details and Rules tabs; Rules only for people who can configure this resource. Both stay mounted to keep unsaved edits. */
export function ResourceEditPage({ resourceId, tab, onTab }: { resourceId: string; tab: "details" | "rules"; onTab: (t: "details" | "rules") => void }) {
  const actor = useActingActor(), resource = useResourcesData().resources.find((r) => r.id === resourceId);
  const rules = !!resource && mayEditRules(actor, resource).allowed;
  if (!rules) return <ResourceForm resourceId={resourceId} />;
  const active = tab === "rules" ? "rules" : "details";
  return <div className="max-w-4xl space-y-5">
    <Tabs value={active} onValueChange={(v) => onTab(v as "details" | "rules")}><TabsList><TabsTrigger value="details">Details</TabsTrigger><TabsTrigger value="rules">Rules</TabsTrigger></TabsList></Tabs>
    <div hidden={active !== "details"}><ResourceForm resourceId={resourceId} /></div>
    <div hidden={active !== "rules"}><h1 className="mb-4 text-2xl font-bold">{resource.name} · Rules</h1><ResourceRulesEditor resource={resource} /></div>
  </div>;
}
