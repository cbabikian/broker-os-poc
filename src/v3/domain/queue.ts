import { nextStage } from "./actions";
import { can } from "./permissions";
import type { AppData, Notice, Person, Promo, Transaction } from "./types";

/** What this person can act on next: reviewers approve/confirm, office managers fund/file. */
export function actionableFor(tx: Transaction, actor: Person) {
  if (tx.lane === "pending_review")
    return tx.reviewStep === "broker" ? can(actor, "review.final") : can(actor, "doc.review");
  if (tx.lane === "approved") {
    const next = nextStage(tx.stages);
    return next ? can(actor, `stage.${next}`) : false;
  }
  return false;
}

/** Everyone a notice targets, by office and role. */
export const audienceOf = (data: AppData, n: Notice) =>
  data.people.filter(
    (p) =>
      (n.audience.officeIds === "all" || n.audience.officeIds.includes(p.officeId)) &&
      (n.audience.roles === "all" || n.audience.roles.includes(p.role)),
  );

/**
 * Banners this person should see on Home: in date, not paused, targeted at their office and role,
 * not hidden by them in the last 7 days, and Lone Wolf offers only if the brokerage allows them.
 * Brokerage notices come first, then vendors, then Lone Wolf.
 */
export function promosFor(
  data: AppData,
  person: Person,
  hidden: Record<string, string> = {},
): Promo[] {
  // Agents only, and not former agents or recruits still onboarding (critic P9, P15).
  if (person.role !== "agent" || person.inactive) return [];
  if (data.recruits.some((r) => r.personId === person.id && r.status === "open")) return [];
  const t = new Date(data.now).getTime();
  const week = 7 * 86400000;
  const order = { brokerage: 0, vendor: 1, lonewolf: 2 } as const;
  return data.promos
    .filter((p) => !p.paused)
    .filter((p) => p.source !== "lonewolf" || data.settings.lonewolfPromos)
    .filter((p) => p.source !== "vendor" || data.settings.vendorPromos)
    .filter((p) => new Date(p.start).getTime() <= t && new Date(p.end).getTime() >= t)
    .filter((p) => p.audience.officeIds === "all" || p.audience.officeIds.includes(person.officeId))
    .filter((p) => p.audience.roles === "all" || p.audience.roles.includes(person.role))
    .filter((p) => !hidden[p.id] || t - new Date(hidden[p.id]!).getTime() > week)
    .sort((a, b) => order[a.source] - order[b.source]);
}
