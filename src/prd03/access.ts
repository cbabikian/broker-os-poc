import type { Actor, Audience, OrgUnit, ScopedItem } from "./types";
import { getAncestors, getDescendants, getRoot, getChildren, getUnit, isInAudience, managesUnit } from "./orgScope";
import { isOwner } from "./ownership";
import { ACCESS_CONFIG, DATA_KINDS, DEFAULT_HOME_CITY, HOME_CITY_BY_UNIT, type AccessConfig } from "./accessConfig";

/** Generic helpers. No person, office or persona names here; everything comes from config and the org tree. */

const withBelow = (user: Actor, id: string, below: boolean) => (below ? [id, ...getDescendants(user.org, id)] : [id]);

/** Unit ids the user may select as a viewing context. */
export function getAuthorizedUnitIds(user: Actor, config: AccessConfig = ACCESS_CONFIG): Set<string> {
  const ids = new Set<string>();
  const add = (list: string[]) => list.forEach((x) => getUnit(user.org, x) && ids.add(x));
  if (config.defaultRules.homeUnitAndBelow) add(withBelow(user, user.person.homeUnitId, true));
  if (config.defaultRules.managedUnitsViewable) user.assignment.managedUnitIds.forEach((m) => add(withBelow(user, m, true)));
  config.viewGrants
    .filter((g) => (g.personId ? g.personId === user.person.id : true) && (g.role ? g.role === user.assignment.role : true) && (g.personId || g.role))
    .forEach((g) => add(withBelow(user, g.unitId, g.includeBelow)));
  return ids;
}

export interface ContextOption { unit: OrgUnit; depth: number; levelLabel: string }
/** Authorized contexts in tree order; depth counts authorized ancestors (for indentation). */
export function getAuthorizedContexts(user: Actor, config: AccessConfig = ACCESS_CONFIG): ContextOption[] {
  const ids = getAuthorizedUnitIds(user, config);
  const out: ContextOption[] = [];
  const walk = (u: OrgUnit, depth: number) => {
    const here = ids.has(u.id);
    if (here) out.push({ unit: u, depth, levelLabel: user.org.levels.find((l) => l.id === u.levelId)?.label ?? "" });
    getChildren(user.org, u.id).forEach((c) => walk(c, here ? depth + 1 : depth));
  };
  const root = getRoot(user.org);
  if (root) walk(root, 0);
  return out;
}

export const isAuthorizedContext = (user: Actor, contextId: string) => getAuthorizedUnitIds(user).has(contextId);

/** Inherited = the context and its ancestors; rollUp = authorized descendants. */
export function getContextScope(user: Actor, contextId: string) {
  const auth = getAuthorizedUnitIds(user);
  return {
    inherited: [contextId, ...getAncestors(user.org, contextId)],
    rollUp: getDescendants(user.org, contextId).filter((d) => auth.has(d)),
  };
}

/** Publication units: explicit, else the audience's units, else the owner unit. */
export const publicationUnits = (item: ScopedItem) =>
  item.publicationUnitId ? [item.publicationUnitId] : item.audience?.unitIds.length ? item.audience.unitIds : [item.ownerUnitId];

const isNarrowed = (a: Audience | undefined) => !!a && (!!a.jobRoles?.length || !!a.newAgentsOnly || !!a.personIds?.length);
export const visibilityModeOf = (item: ScopedItem) => item.visibilityMode ?? (isNarrowed(item.audience) ? "restricted" : "inherit");

/** Context-aware visibility. Seeing never implies managing. */
export function isVisibleInContext(item: ScopedItem, user: Actor, contextId: string): boolean {
  if (item.personal) return isOwner(item, user); // personal data ignores context
  const scope = getContextScope(user, contextId);
  const inScope = new Set([...scope.inherited, ...scope.rollUp]);
  const pubs = publicationUnits(item);
  if (!pubs.some((u) => inScope.has(u))) return false;
  if (visibilityModeOf(item) === "restricted")
    return isInAudience(item.audience, user) || isOwner(item, user) || managesUnit(user, item.ownerUnitId);
  const auth = getAuthorizedUnitIds(user);
  // Covered when the unit is authorized, or it is an ancestor of the (authorized) context it is inherited into.
  return pubs.some((u) => inScope.has(u) && (auth.has(u) || (auth.has(contextId) && scope.inherited.includes(u))));
}

export const isContextScopedKind = (kind: string) => DATA_KINDS[kind] !== "personal";

/** Home city content for a unit, from HOME_CITY_BY_UNIT (nearest listed ancestor-or-self). */
export function homeCityForUnit(user: Pick<Actor, "org">, unitId: string): "austin" | "dallas" {
  const chain = [unitId, ...getAncestors(user.org, unitId)];
  for (const id of chain) {
    const hit = HOME_CITY_BY_UNIT.find((m) => m.unitId === id);
    if (hit) return hit.city;
  }
  return DEFAULT_HOME_CITY;
}
