import { useMemo } from "react";
import { usePrd03Data } from "../store";
import { useResourcesData } from "./store";
import { withEventHolds } from "./eventHolds";

/** Resource data with computed event holds merged in for availability and conflicts (read-only). */
export function useResourcesWithHolds() {
  const data = useResourcesData(), events = usePrd03Data().events;
  return useMemo(() => withEventHolds(data, events), [data, events]);
}
