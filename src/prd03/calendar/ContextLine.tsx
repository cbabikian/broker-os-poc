import { Link } from "@tanstack/react-router";
import { useActingActor, useViewingContext } from "../HomeStateProvider";
import { getUnit } from "../orgScope";

export function ContextLine() {
  const actor = useActingActor();
  const [contextId] = useViewingContext();
  return <p className="text-xs text-muted-foreground">Organizational events shown for: {getUnit(actor.org, contextId)?.name ?? contextId} <Link to="/" className="ml-2 font-semibold text-primary hover:underline">Change view</Link></p>;
}