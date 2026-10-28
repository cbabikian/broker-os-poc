import { createContext, useCallback, useContext, useEffect, useMemo, useState, type Dispatch, type ReactNode, type SetStateAction } from "react";
import type { Role } from "@/lib/roles";
import type { Office } from "@/lib/offices";
import { applyViewingAs, officeIdToUnitId } from "./bridge";
import { getPrd03Data, useActiveActor } from "./store";
import { getManagedUnitIds, getUnit, getVisibleUnitIds } from "./orgScope";
import { getAuthorizedContexts, getAuthorizedUnitIds, homeCityForUnit, type ContextOption } from "./access";
import { switchClient, type Client, type ClientState } from "./client";
import { getVisibleEvents } from "./events/visibility";
import { CATEGORY_IDS } from "./events/categories";
import { addDays, today } from "./dates";

type S<T> = [T, Dispatch<SetStateAction<T>>];
interface Ctx {
  role: S<Role>;
  office: S<Office>;
  context: [string, (id: string) => void];
  client: [Client, (c: Client) => void];
}

// Reuse one context across hot reloads so a reloaded module still finds the mounted provider.
const g = globalThis as unknown as { __bosHomeStateCtx?: React.Context<Ctx | null> };
const HomeStateContext = (g.__bosHomeStateCtx ??= createContext<Ctx | null>(null));
const AUSTIN: Office = { id: "austin", name: "Austin Central Office" };

/**
 * In-memory only (resets on refresh). Holds "Viewing as", the selected organizational viewing context
 * (welcome-area dropdown) and the selected client. `office` is derived from the context for existing code.
 */
export function HomeStateProvider({ children }: { children: ReactNode }) {
  const role = useState<Role>("Agent");
  const base = useActiveActor();
  const actor = applyViewingAs(base, role[0]);
  const home = base.person.homeUnitId;
  const [cs, setCs] = useState<ClientState>({ selectedClient: "brokerage", contextId: home, remembered: {} });
  const authorized = useMemo(() => getAuthorizedUnitIds(actor), [actor]);

  // Fall back to the home unit only when "Viewing as" makes the selection unauthorized.
  useEffect(() => {
    if (!authorized.has(cs.contextId)) setCs((s) => ({ ...s, contextId: home }));
  }, [authorized, cs.contextId, home]);

  const setContext = useCallback((id: string) => setCs((s) => ({ ...s, contextId: id })), []);
  const setClient = useCallback(
    (c: Client) => setCs((s) => switchClient(s, c, (id) => authorized.has(id), home)),
    [authorized, home],
  );

  const office: Office = {
    id: homeCityForUnit(actor, cs.contextId),
    name: getUnit(actor.org, cs.contextId)?.name ?? AUSTIN.name,
  };
  const setOffice: Dispatch<SetStateAction<Office>> = (next) => {
    const o = typeof next === "function" ? next(office) : next;
    setContext(officeIdToUnitId(o.id));
  };

  const value: Ctx = { role, office: [office, setOffice], context: [cs.contextId, setContext], client: [cs.selectedClient, setClient] };
  return <HomeStateContext.Provider value={value}>{children}<DevHelper role={role[0]} /></HomeStateContext.Provider>;
}

function useCtx(): Ctx {
  const c = useContext(HomeStateContext);
  // Fallback keeps the page working (same defaults) if the provider is ever not found.
  const role = useState<Role>("Agent");
  const office = useState<Office>(AUSTIN);
  const ctx = useState("austin-central");
  const client = useState<Client>("brokerage");
  return c ?? { role, office, context: ctx, client };
}
export const useHomeRole = () => useCtx().role;
export const useHomeOffice = () => useCtx().office;
/** Selected organizational viewing context (unit id) and its setter. */
export const useViewingContext = () => useCtx().context;
export const useSelectedClient = () => useCtx().client;

/** Melissa acting with the role chosen in "Viewing as". New PRD-03 components use this with can(). */
export function useActingActor() {
  const [role] = useHomeRole();
  return applyViewingAs(useActiveActor(), role);
}

/** Authorized contexts for the dropdown, in hierarchy order. */
export function useAuthorizedContexts(): ContextOption[] {
  const actor = useActingActor();
  return getAuthorizedContexts(actor);
}

/** Validation only: window.prd03PermissionDetails() and window.prd03Debug() in the browser console. */
function DevHelper({ role }: { role: Role }) {
  const actor = useActingActor();
  const [contextId] = useViewingContext();
  const [client, setClient] = useSelectedClient();
  useEffect(() => {
    const w = window as unknown as Record<string, unknown>;
    w["prd03PermissionDetails"] = () => ({
      viewingAs: role,
      person: actor.person.name,
      actingRole: actor.assignment.role,
      managedUnits: getManagedUnitIds(actor),
      visibleUnits: getVisibleUnitIds(actor),
    });
    w["prd03Debug"] = (opts?: { client?: Client }) => {
      if (opts?.client) { setClient(opts.client); return "Client switched; call prd03Debug() again to see the result."; }
      const d = getPrd03Data();
      const range = { start: addDays(today(), -30), end: addDays(today(), 60) };
      const filters = { calendars: CATEGORY_IDS, office: "all", includeBelow: false, showCancelled: false, q: "" };
      return {
        identity: { person: actor.person.name, homeUnit: actor.person.homeUnitId, viewingAs: role, actingRole: actor.assignment.role, managedUnits: actor.assignment.managedUnitIds },
        selectedClient: client,
        selectedContext: contextId,
        authorizedContexts: getAuthorizedContexts(actor).map((c) => `${"  ".repeat(c.depth)}${c.unit.name} (${c.levelLabel})`),
        scopedEventCount: new Set(getVisibleEvents(actor, filters, range, d, { contextId }).map((v) => v.event.id)).size,
        unscopedEventCount: new Set(getVisibleEvents(actor, filters, range, d).map((v) => v.event.id)).size,
      };
    };
  }, [actor, role, contextId, client, setClient]);
  return null;
}
