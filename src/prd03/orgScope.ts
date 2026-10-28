import type { Actor, Audience, Org } from "./types";

/** Generic tree helpers. They never reference specific level names. */
export const getUnit = (org: Org, id: string) => org.units.find((u) => u.id === id);
export const getRoot = (org: Org) => org.units.find((u) => u.parentId === null);
export const getChildren = (org: Org, id: string) => org.units.filter((u) => u.parentId === id);

export function getDescendants(org: Org, id: string) {
  const out: string[] = [];
  const walk = (pid: string) => getChildren(org, pid).forEach((c) => { out.push(c.id); walk(c.id); });
  walk(id);
  return out;
}

export function getAncestors(org: Org, id: string) {
  const out: string[] = [];
  let cur = getUnit(org, id);
  while (cur?.parentId) { out.push(cur.parentId); cur = getUnit(org, cur.parentId); }
  return out;
}

export const isWithin = (org: Org, unitId: string, ancestorId: string) =>
  unitId === ancestorId || getAncestors(org, unitId).includes(ancestorId);

/** Physical locations at or below the given units. */
export function getLocations(org: Org, unitIds: string[]) {
  const ids = new Set(unitIds.flatMap((id) => [id, ...getDescendants(org, id)]));
  return org.units.filter((u) => ids.has(u.id) && u.isLocation);
}

/** Units whose published content the user can see: home unit, its ancestors and descendants. */
export function getVisibleUnitIds(user: Actor) {
  const h = user.person.homeUnitId;
  return [h, ...getAncestors(user.org, h), ...getDescendants(user.org, h)];
}

/** Units the user may administer: managedUnitIds plus everything below. */
export function getManagedUnitIds(user: Actor) {
  const ids = new Set<string>();
  user.assignment.managedUnitIds.forEach((id) => { ids.add(id); getDescendants(user.org, id).forEach((d) => ids.add(d)); });
  return [...ids];
}

export const managesUnit = (user: Actor, unitId: string) => getManagedUnitIds(user).includes(unitId);

export function isInAudience(audience: Audience | undefined, user: Actor) {
  if (!audience) return false;
  if (audience.personIds?.includes(user.person.id)) return true;
  const home = user.person.homeUnitId;
  const unitMatch = audience.unitIds.some((u) => u === home || (audience.includeBelow && isWithin(user.org, home, u)));
  if (!unitMatch) return false;
  if (audience.newAgentsOnly && !user.person.isNewAgent) return false;
  return !audience.jobRoles || audience.jobRoles.includes(user.person.jobRole);
}
