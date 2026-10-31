import { nextStage } from "./actions";
import { can } from "./permissions";
import type { AppData, Notice, Person, Transaction } from "./types";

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
