import type { Actor, ScopedItem } from "./types";
import { isInAudience } from "./orgScope";

/** Eligibility is separate from visibility: the item's eligibility rule, defaulting to its audience. */
export const isEligible = (user: Actor, item: ScopedItem) => {
  const rule = item.eligibility ?? item.audience;
  return isInAudience(rule, user) && (!rule?.permissionRoles?.length || rule.permissionRoles.includes(user.assignment.role));
};
