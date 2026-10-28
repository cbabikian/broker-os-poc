import type { Actor, Person } from "../types";
import { addDays, today } from "../dates";
import { getUnit, managesUnit } from "../orgScope";
import type { Task, TasksData } from "./types";

/** Display-only sample transactions for task context. This is not a Transact rebuild. */
export const TRANSACTIONS_VERSION = 1;
export type TransactionStatus = "Active" | "Under Contract" | "Pending" | "Closing" | "Closed";
export interface Transaction {
  id: string; address: string; city: string;
  type: "Residential Sale" | "Residential Lease" | "Purchase";
  clientSide: "Buyer" | "Seller"; status: TransactionStatus;
  contractDate: string | null; closingDate: string | null; nextDeadline: { label: string; date: string } | null;
  clientName: string; agentId: string; officeId: string;
}
const day = (n: number) => addDays(today(), n).toISOString().slice(0, 10);
const tx = (id: string, address: string, city: string, type: Transaction["type"], clientSide: Transaction["clientSide"], status: TransactionStatus, contract: number | null, closing: number | null, deadline: [string, number] | null, clientName: string, agentId: string, officeId: string): Transaction =>
  ({ id, address, city, type, clientSide, status, contractDate: contract === null ? null : day(contract), closingDate: closing === null ? null : day(closing), nextDeadline: deadline ? { label: deadline[0], date: day(deadline[1]) } : null, clientName, agentId, officeId });

/** demo-deal-0..2 are the records already referenced by the seeded transaction tasks. */
export const SAMPLE_TRANSACTIONS: Transaction[] = [
  tx("demo-deal-0", "1234 Oak Meadow Dr", "Austin, TX", "Residential Sale", "Seller", "Under Contract", -6, 24, ["Seller disclosure due", 5], "Grace & Owen Patel", "melissa-davis", "austin-central"),
  // Status moved on after the inspection task was sent (snapshot: Under Contract).
  tx("demo-deal-1", "8902 Cedar Ridge Ln", "Austin, TX", "Purchase", "Buyer", "Pending", -10, 20, ["Inspection response", 6], "Marcus Lee", "melissa-davis", "austin-central"),
  tx("demo-deal-2", "410 Lakeshore Blvd", "Austin, TX", "Purchase", "Buyer", "Closing", -30, 7, ["Final walkthrough", 6], "Hannah Brooks", "melissa-davis", "austin-central"),
  tx("demo-deal-3", "77 Barton Hills Ct", "Austin, TX", "Residential Lease", "Seller", "Active", null, null, ["Listing photos", 3], "Olivia Chen", "michael-torres", "hill-country-team"),
  tx("demo-deal-4", "2201 Riverside Ter", "Austin, TX", "Residential Sale", "Seller", "Pending", -12, 18, ["Appraisal", 4], "Theo Ramirez", "emily-carter", "lakeshore-group"),
  tx("demo-deal-5", "505 Congress Ave #1204", "Austin, TX", "Purchase", "Buyer", "Under Contract", -4, 26, ["Option period ends", 3], "Sofia Alvarez", "jessica-martinez", "austin-downtown"),
  tx("demo-deal-6", "1888 Preston Oaks Rd", "Dallas, TX", "Residential Sale", "Seller", "Closing", -28, 5, ["Title commitment", 2], "Nathan Brooks", "david-kim", "dallas-north"),
  tx("demo-deal-7", "640 Brushy Creek Dr", "Cedar Park, TX", "Purchase", "Buyer", "Closed", -45, -3, null, "Ava Thompson", "luis-herrera", "cedar-park"),
];
export const getTransaction = (id: string | null | undefined) => SAMPLE_TRANSACTIONS.find(t => t.id === id);

/** Agents attach their own files; Brokers files in offices they manage and below; Admins all. Never reads Viewing as context. */
export function transactionAccess(actor: Actor, t: Transaction): { allowed: boolean; reason: string } {
  const role = actor.assignment.role;
  if (role === "brokerage_admin") return { allowed: true, reason: "Admins can attach any transaction." };
  if (t.agentId === actor.person.id) return { allowed: true, reason: "This is your transaction." };
  if (role === "office_admin") return managesUnit(actor, t.officeId) ? { allowed: true, reason: "This transaction is in an office you manage." } : { allowed: false, reason: `This transaction belongs to ${getUnit(actor.org, t.officeId)?.name ?? "another office"}, which you don't manage.` };
  return { allowed: false, reason: "Agents can only attach their own transactions." };
}
export const attachableTransactions = (actor: Actor) => SAMPLE_TRANSACTIONS.filter(t => transactionAccess(actor, t).allowed);
export function searchTransactions(query: string, actor: Actor, people: Person[]) {
  const q = query.trim().toLowerCase();
  const text = (t: Transaction) => `${t.address} ${t.city} ${t.clientName} ${t.status} ${people.find(p => p.id === t.agentId)?.name ?? ""}`.toLowerCase();
  const hits = SAMPLE_TRANSACTIONS.filter(t => !q || text(t).includes(q));
  return { matches: hits.filter(t => transactionAccess(actor, t).allowed), denied: q ? hits.filter(t => !transactionAccess(actor, t).allowed).map(t => ({ id: t.id, address: t.address, reason: transactionAccess(actor, t).reason })) : [] };
}
export const transactionSummary = (t: Transaction) => `${t.type} · ${t.clientSide} side · ${t.status}${t.nextDeadline ? ` · ${t.nextDeadline.label}: ${fmtDate(t.nextDeadline.date)}` : ""}`;
export const fmtDate = (d: string | null) => d ? new Date(`${d}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "—";
export const transactionRecord = (t: Transaction): NonNullable<Task["relatedRecord"]> => ({ type: "transaction", id: t.id, label: t.address, summary: transactionSummary(t), deepLink: `/tasks/transact?record=${t.id}` });
/** One-line note when the sample status moved on since the task was sent. */
export function statusChangedNote(task: Task, list: Transaction[] = SAMPLE_TRANSACTIONS) {
  const current = list.find(t => t.id === task.relatedRecord?.id);
  return current && task.transactionSnapshot && task.transactionSnapshot.status !== current.status ? `Transaction status changed since this task was sent (${task.transactionSnapshot.status} → ${current.status}).` : null;
}
/** Tasks on a transaction that the viewer can already see; attachment never widens visibility. */
export const tasksForTransaction = (id: string, data: TasksData, visible: (task: Task) => boolean) => data.tasks.filter(t => t.relatedRecord?.id === id && visible(t));
