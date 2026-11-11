/**
 * Phase 6 (lab run 6): the pure rules for who can do what. One function decides whether a person can see a live file
 * (txAccess) and says why; the lists use it, the "why" panels show it (critic P14). No writes here (actions.access.ts).
 */
import { CLIENT_NAME, ROLE_RANK, lwaNow, norm } from "./lwa";
import { can, ROLE_LABEL } from "./permissions";
import type {
  AccessData,
  AppData,
  ArchiveCopy,
  ClientContext,
  ClientRecord,
  Edition,
  MemberUser,
  Person,
  PlatformUser,
  ProductId,
  RoleDef,
  RoleId,
  Scope,
  Src,
  Transaction,
  UserAccess,
} from "./types";

export const SUMMIT = "summit";
export const accessOf = (data: AppData): AccessData | undefined => data.access;

// ---------- editions (D14, D18) ----------
export const EDITION_LABEL: Record<Edition, string> = {
  agent: "Transact agent edition",
  lite: "Broker Lite",
  edition: "Broker Edition",
  pro: "Broker Pro (in Broker OS)",
};
export const EDITION_GIVES: Record<Edition, string> = {
  agent: "Their own transactions. No offices, no transfers, no user management.",
  lite: "Offices and transaction transfer. Users, roles and offices come from the association's roster feed.",
  edition:
    "Offices, transaction transfer and office review. Users, roles and offices come from the association's roster feed.",
  pro: "Everything in Broker Edition, plus the brokerage manages its own people, roles, products, offices and teams.",
};
export const EDITION_RANK: Record<Edition, number> = { agent: 0, lite: 1, edition: 2, pro: 3 };
export const clientById = (data: AppData, id: string | undefined): ClientRecord | undefined =>
  data.access?.clients.find((c) => c.id === id);
/** Who manages users on this client: the brokerage itself (Pro) or the association's feed. */
export const managesOwnUsers = (c: ClientRecord | undefined) => c?.edition === "pro";

// ---------- people ----------
export const summitUser = (
  data: AppData,
  personId: string | undefined,
): PlatformUser | undefined =>
  personId
    ? data.lwa?.users.find((u) => u.personId === personId && u.status !== "deactivated")
    : undefined;
export const userById = (data: AppData, userId: string | undefined) =>
  data.lwa?.users.find((u) => u.id === userId);
export const personOfUser = (data: AppData, userId: string | undefined) => {
  const u = userById(data, userId);
  return u?.personId ? data.people.find((p) => p.id === u.personId) : undefined;
};
const isActive = (data: AppData, userId: string) => {
  const u = userById(data, userId);
  const p = personOfUser(data, userId);
  return Boolean(u && u.status === "active" && p && !p.inactive);
};

// ---------- roles and scope ----------
export const SCOPE_LABEL: Record<Scope, string> = {
  own: "Their own files",
  offices: "Files in their offices",
  all: "Whole brokerage",
};
export const SCOPE_RANK: Record<Scope, number> = { own: 0, offices: 1, all: 2 };
export const templateId = (base: RoleId) => `role-${base}`;
export function roleOfUser(data: AppData, userId: string | undefined): RoleDef | undefined {
  const a = data.access;
  const u = userById(data, userId);
  if (!a || !u) return undefined;
  const ua = a.users[u.id];
  return (
    a.roles.find((r) => r.id === (ua?.roleId ?? templateId(u.roleId))) ??
    a.roles.find((r) => r.id === templateId(u.roleId))
  );
}
export const rolesFor = (data: AppData, clientId = SUMMIT) =>
  (data.access?.roles ?? []).filter((r) => r.clientId === clientId);
export const peopleOnRole = (data: AppData, roleId: string) =>
  (data.lwa?.users ?? []).filter(
    (u) => u.status !== "deactivated" && roleOfUser(data, u.id)?.id === roleId,
  );

/** Plain-language preview of a role (feature role-scope). */
export function rolePreview(data: AppData, role: RoleDef): string[] {
  const out: string[] = [];
  out.push(
    role.scope === "all"
      ? "Sees every live file in the brokerage."
      : role.scope === "offices"
        ? "Sees live files in the offices they belong to (primary and secondary)."
        : "Sees the live files where they are the agent.",
  );
  out.push(
    "Plus the files of people they support: their team's members if they lead a team, and agents who named them as an assistant.",
  );
  const fake = {
    id: "_",
    name: "",
    initials: "",
    role: role.base,
    title: "",
    officeId: "",
    email: "",
  } as Person;
  const does: string[] = [];
  if (can(fake, "doc.review")) does.push("review documents");
  if (can(fake, "stage.funding")) does.push("request and approve payouts");
  if (can(fake, "rules.manage")) does.push("manage checklists");
  if (can(fake, "users.manage")) does.push("set people up");
  if (can(fake, "onboarding.manage")) does.push("run onboarding");
  out.push(
    does.length
      ? `Can ${does.join(", ")} (from the ${ROLE_LABEL[role.base]} template).`
      : `Works their own deals (from the ${ROLE_LABEL[role.base]} template).`,
  );
  out.push(
    role.defaults.length
      ? `Gets ${role.defaults.map((p) => PRODUCT_LABEL[p]).join(", ")} by default; any person can have more or fewer.`
      : "Gets no products by default.",
  );
  return out;
}

// ---------- products and seats ----------
export const PRODUCT_LABEL: Record<ProductId, string> = {
  transact: "Transact",
  authentisign: "Authentisign",
  brokeros: "Broker OS tools",
  backoffice: "Back Office",
  cloudcma: "Cloud CMA",
};
export interface ProductLine {
  product: ProductId;
  from: "role" | "added";
  src: Src;
}
export function productsOf(data: AppData, userId: string): ProductLine[] {
  const a = data.access;
  const role = roleOfUser(data, userId);
  const ua = a?.users[userId];
  if (!a || !role) return [];
  const removed = new Set((ua?.removes ?? []).map((r) => r.product));
  const out: ProductLine[] = role.defaults
    .filter((p) => !removed.has(p))
    .map((p) => ({ product: p, from: "role", src: role.src }));
  for (const add of ua?.adds ?? [])
    if (!out.some((o) => o.product === add.product))
      out.push({ product: add.product, from: "added", src: add.src });
  return out;
}
export const hasProduct = (data: AppData, userId: string | undefined, p: ProductId) =>
  Boolean(userId && productsOf(data, userId).some((l) => l.product === p));
/** A person's own products, by persona: used to show or hide product areas in the shell. Without phase 6 data: yes. */
export const personHas = (data: AppData, personId: string, p: ProductId) => {
  if (!data.access) return true;
  const u = summitUser(data, personId);
  return u ? hasProduct(data, u.id, p) : true;
};
export const seatUse = (data: AppData, product: ProductId, clientId = SUMMIT) =>
  (data.lwa?.users ?? []).filter(
    (u) => u.status !== "deactivated" && hasProduct(data, u.id, product),
  ).length;
export const licence = (data: AppData, product: ProductId, clientId = SUMMIT) =>
  data.access?.licences.find((l) => l.clientId === clientId && l.product === product);
/** Every product over its seats (critic P13: checked after every write that changes products, whatever the path). */
export function seatViolations(data: AppData): string[] {
  const out: string[] = [];
  for (const l of data.access?.licences ?? []) {
    if (l.clientId !== SUMMIT || l.seats === null) continue;
    const used = seatUse(data, l.product);
    if (used > l.seats) out.push(`${PRODUCT_LABEL[l.product]}: ${used} people, ${l.seats} seats`);
  }
  return out;
}

// ---------- who may grant what (critic P7) ----------
export const scopeOfPerson = (data: AppData, person: Person): Scope => {
  const u = summitUser(data, person.id);
  return roleOfUser(data, u?.id)?.scope ?? (can(person, "tx.viewAll") ? "all" : "own");
};
export function assignableProducts(data: AppData, actor: Person): ProductId[] {
  if (actor.role === "broker")
    return (data.access?.licences ?? []).filter((l) => l.clientId === SUMMIT).map((l) => l.product);
  const u = summitUser(data, actor.id);
  return u ? productsOf(data, u.id).map((l) => l.product) : [];
}
export function mayGiveRole(data: AppData, actor: Person, role: RoleDef): string | undefined {
  if (ROLE_RANK[role.base] > ROLE_RANK[actor.role]) return `${role.name} is above your own role.`;
  if (SCOPE_RANK[role.scope] > SCOPE_RANK[scopeOfPerson(data, actor)])
    return `${role.name} sees more than you do (${SCOPE_LABEL[role.scope]}).`;
  const mine = assignableProducts(data, actor);
  const extra = role.defaults.filter((p) => !mine.includes(p));
  if (extra.length)
    return `${role.name} gives ${extra.map((p) => PRODUCT_LABEL[p]).join(", ")}, which you can't give.`;
  return undefined;
}

// ---------- offices ----------
export const officesOfUser = (data: AppData, userId: string | undefined) =>
  userById(data, userId)?.officeIds ?? [];
export const officeName = (data: AppData, id: string) =>
  data.offices.find((o) => o.id === id)?.name ??
  data.access?.memberOffices.find((o) => o.id === id)?.name ??
  id;

// ---------- people they support (D17: a scope of people, additive to any role; critic P3, P9, P17) ----------
export function supportedAgents(
  data: AppData,
  userId: string | undefined,
): Array<{ personId: string; via: "team" | "assistant"; label: string }> {
  const a = data.access;
  if (!a || !userId || !isActive(data, userId)) return [];
  const out: Array<{ personId: string; via: "team" | "assistant"; label: string }> = [];
  for (const t of a.teams) {
    if (t.clientId !== SUMMIT || t.leadId !== userId) continue;
    for (const m of t.memberIds) {
      const p = personOfUser(data, m);
      if (p && isActive(data, m) && m !== userId)
        out.push({ personId: p.id, via: "team", label: t.name });
    }
  }
  for (const d of a.delegations) {
    if (d.clientId !== SUMMIT || d.assistantId !== userId || !isActive(data, d.agentId)) continue;
    const p = personOfUser(data, d.agentId);
    if (p) out.push({ personId: p.id, via: "assistant", label: `assistant to ${p.name}` });
  }
  return out;
}

// ---------- the one rule: can this person see this live file, and why (features why-access, office-management) ----------
export type ReasonCode =
  | "personal-owner"
  | "personal-other"
  | "personal-locked"
  | "released"
  | "own"
  | "left-office"
  | "scope-all"
  | "scope-offices"
  | "team"
  | "assistant"
  | "none";
export interface AccessAnswer {
  can: boolean;
  reasons: Array<{ code: ReasonCode; text: string }>;
}
const srcText = (s: Src | undefined) =>
  !s
    ? ""
    : s.by === "feed"
      ? "set by the association's roster feed"
      : s.by === "upgrade"
        ? "carried over by the upgrade"
        : s.by === "seed"
          ? "set at setup"
          : `set by ${s.who ?? "a person"}${s.locked ? " (locked against the feed)" : ""}`;
export const archiveFor = (
  data: AppData,
  txId: string,
  personId: string,
): ArchiveCopy | undefined => {
  // An archive copy stands for "the file stayed with an office they left"; it lapses while they are back in that
  // office (build critic N1), so moving back returns the live file.
  const tx = data.transactions.find((t) => t.id === txId);
  const offices = summitUser(data, personId)?.officeIds ?? [];
  if (tx && offices.includes(tx.officeId)) return undefined;
  return [...(data.access?.archives ?? [])]
    .reverse()
    .find((x) => x.txId === txId && x.forPersonId === personId);
};

export function txAccess(
  data: AppData,
  actor: Person,
  tx: Transaction,
  client: ClientContext = "all",
  personalLocked = false,
): AccessAnswer {
  // 1. Phase 5: the person's own client is another client's data (critic P14: the split is the first rule).
  if (tx.owner === "personal") {
    if (tx.agentId !== actor.id)
      return {
        can: false,
        reasons: [
          {
            code: "personal-other",
            text: "Another person's personal transaction: only its owner sees it.",
          },
        ],
      };
    if (personalLocked)
      return {
        can: false,
        reasons: [
          {
            code: "personal-locked",
            text: "Their personal client is out of reach until they confirm it's them (signed in through an organisation).",
          },
        ],
      };
    if (client === "brokerage")
      return {
        can: false,
        reasons: [
          {
            code: "personal-owner",
            text: `Their own, but the list is showing ${CLIENT_NAME} only.`,
          },
        ],
      };
    return {
      can: true,
      reasons: [
        {
          code: "personal-owner",
          text: "Their own personal transaction (their own client, not the brokerage's).",
        },
      ],
    };
  }
  if (client === "personal")
    return {
      can: false,
      reasons: [{ code: "none", text: "The list is showing their personal client only." }],
    };
  if (tx.status === "released")
    return {
      can: false,
      reasons: [
        {
          code: "released",
          text: "Released to a departing agent: no longer in the brokerage's pipeline.",
        },
      ],
    };
  const reasons: AccessAnswer["reasons"] = [];
  const u = summitUser(data, actor.id);
  const ua = u ? data.access?.users[u.id] : undefined;
  // 2. Own files, unless an Edition-rule move left the file with the office (D16, critic P1).
  if (tx.agentId === actor.id) {
    const arc = archiveFor(data, tx.id, actor.id);
    if (arc)
      reasons.push({
        code: "left-office",
        text: `They left ${officeName(data, tx.officeId)}; the file stayed with the office and they have an archive copy (${arc.at.slice(0, 10)}).`,
      });
    else reasons.push({ code: "own", text: "They are the agent on this file." });
  }
  // 3. Role scope.
  const role = u ? roleOfUser(data, u.id) : undefined;
  const scope: Scope = role?.scope ?? (can(actor, "tx.viewAll") ? "all" : "own");
  const roleName = role?.name ?? ROLE_LABEL[actor.role];
  if (scope === "all")
    reasons.push({
      code: "scope-all",
      text: `Role ${roleName}: ${SCOPE_LABEL.all.toLowerCase()} (role ${srcText(ua?.roleSrc)}).`,
    });
  if (scope === "offices") {
    const offices = u?.officeIds ?? [actor.officeId];
    if (offices.includes(tx.officeId)) {
      const primary = offices[0] === tx.officeId;
      reasons.push({
        code: "scope-offices",
        text: `Role ${roleName} sees files in their offices; ${officeName(data, tx.officeId)} is their ${primary ? "primary" : "secondary"} office (${srcText(ua?.officeSrc[tx.officeId])}).`,
      });
    }
  }
  // 4. People they support.
  for (const s of supportedAgents(data, u?.id)) {
    if (s.personId !== tx.agentId) continue;
    // Support reaches only what the agent still has: not a file they left with an office (D16).
    if (archiveFor(data, tx.id, s.personId)) continue;
    reasons.push(
      s.via === "team"
        ? { code: "team", text: `They lead ${s.label}, and the agent is on that team.` }
        : { code: "assistant", text: `The agent named them as an assistant.` },
    );
  }
  const can_ = reasons.some((r) => r.code !== "left-office");
  if (!reasons.length)
    reasons.push({
      code: "none",
      text: `Not their file, not in their scope (${SCOPE_LABEL[scope].toLowerCase()}), and they don't support its agent.`,
    });
  return { can: can_, reasons };
}

/** Who can see a file: every active Summit persona, with their reasons (feature why-access, on the transaction). */
export function whoCanSee(data: AppData, tx: Transaction) {
  return data.people
    .filter((p) => !p.inactive)
    .map((p) => ({ person: p, answer: txAccess(data, p, tx) }))
    .filter((x) => x.answer.can);
}

// ---------- office move preview (D16; critic P1, P2, P6, P16) ----------
export interface MovePreview {
  edition: Edition;
  rule: string;
  files: Array<{ txId: string; address: string; outcome: string }>;
  becomesPrimary: boolean;
}
export function previewMove(
  data: AppData,
  clientId: string,
  userId: string,
  from: string,
  to: string | null,
  makePrimary: boolean,
): MovePreview {
  const c = clientById(data, clientId);
  const edition = c?.edition ?? "pro";
  const lite = edition === "lite";
  const rule = lite
    ? "Broker Lite: the agent keeps the files they created in the office they leave, and that office keeps an archive copy."
    : "Broker Edition and up: the files they created in the office they leave stay with that office, and the agent gets an archive copy. No file is handed to another person.";
  const person = clientId === SUMMIT ? personOfUser(data, userId) : undefined;
  const files =
    clientId === SUMMIT
      ? data.transactions
          .filter(
            (t) =>
              t.agentId === person?.id &&
              t.officeId === from &&
              t.status !== "released" &&
              !archiveFor(data, t.id, person.id),
          )
          .map((t) => ({
            txId: t.id,
            address: t.address,
            outcome: lite
              ? "Moves with the agent; the office keeps an archive copy"
              : "Stays with the office; the agent gets an archive copy",
          }))
      : (data.access?.memberTx ?? [])
          .filter((t) => t.clientId === clientId && t.agentId === userId && t.officeId === from)
          .map((t) => ({
            txId: t.id,
            address: t.address,
            outcome: lite
              ? "Moves with the agent; the office keeps an archive copy"
              : "Stays with the office; the agent gets an archive copy",
          }));
  return { edition, rule, files, becomesPrimary: makePrimary || to === null ? makePrimary : false };
}

// ---------- feed (critic P4, P5, P6, P20) ----------
export interface FeedPlanLine {
  clientId: string;
  userId: string;
  name: string;
  field: "office" | "role" | "status";
  before: string;
  after: string;
  outcome: "apply" | "keep-locked" | "replace-person-change" | "end";
  personChange?: Src;
}
const sameSet = (a: string[], b: string[]) =>
  a.length === b.length && a.every((x, i) => x === b[i]);
export function planFeedSync(data: AppData): FeedPlanLine[] {
  const a = data.access;
  if (!a) return [];
  const out: FeedPlanLine[] = [];
  for (const row of a.feed) {
    const su = userById(data, row.userId);
    if (su) {
      // A Broker OS brokerage: the feed governs membership status and offices, never roles or products (P20).
      const name = `${su.firstName} ${su.lastName}`;
      const ua = a.users[su.id];
      if (row.status === "inactive" && su.status === "active") {
        out.push({
          clientId: SUMMIT,
          userId: su.id,
          name,
          field: "status",
          before: "active",
          after: "inactive",
          outcome: "end",
        });
        continue;
      }
      if (!sameSet(row.officeIds, su.officeIds)) {
        // A person's change counts whether they added the office (still there) or took it out (the feed re-adds it).
        const touched = [
          ...su.officeIds.filter((o) => !row.officeIds.includes(o)).map((o) => ua?.officeSrc[o]),
          ...row.officeIds
            .filter((o) => !su.officeIds.includes(o))
            .map((o) => ua?.officeRemoved?.[o]),
        ];
        const personSrcs = touched.filter((s): s is Src => Boolean(s && s.by === "person"));
        const locked = personSrcs.find((s) => s.locked);
        const pc = personSrcs[0];
        out.push({
          clientId: SUMMIT,
          userId: su.id,
          name,
          field: "office",
          before: su.officeIds.map((o) => officeName(data, o)).join(" + "),
          after: row.officeIds.map((o) => officeName(data, o)).join(" + "),
          outcome: locked ? "keep-locked" : pc ? "replace-person-change" : "apply",
          ...(locked ? { personChange: locked } : pc ? { personChange: pc } : {}),
        });
      }
      continue;
    }
    const mu = a.memberUsers.find((m) => m.id === row.userId);
    if (!mu) continue;
    const name = `${mu.firstName} ${mu.lastName}`;
    // After an upgrade the brokerage is Broker Pro: the feed brings membership and offices, never roles (P20, critic X4).
    const pro = managesOwnUsers(clientById(data, mu.clientId));
    if (row.status === "inactive" && mu.status === "active")
      out.push({
        clientId: mu.clientId,
        userId: mu.id,
        name,
        field: "status",
        before: "active",
        after: "inactive",
        outcome: "end",
      });
    if (!sameSet(row.officeIds, mu.officeIds))
      out.push({
        clientId: mu.clientId,
        userId: mu.id,
        name,
        field: "office",
        before: mu.officeIds.map((o) => officeName(data, o)).join(" + "),
        after: row.officeIds.map((o) => officeName(data, o)).join(" + "),
        outcome: "apply",
      });
    if (!pro && row.role && row.role !== mu.role)
      out.push({
        clientId: mu.clientId,
        userId: mu.id,
        name,
        field: "role",
        before: ROLE_LABEL[mu.role],
        after: ROLE_LABEL[row.role],
        outcome: "apply",
      });
  }
  return out;
}

// ---------- upgrade (D15, D18; critic P10, P11, P12) ----------
export interface UpgradeRow {
  user: MemberUser;
  before: string;
  after: string;
  account: "kept" | "matched" | "conflict" | "none";
  note: string;
}
export interface UpgradePreview {
  from: ClientRecord;
  to: { id: string; name: string };
  rows: UpgradeRow[];
  offices: number;
  transactions: number;
  accountsNow: number;
  conflicts: number;
  done: boolean;
  blockers: string[];
}
export const upgradeTargetId = (fromId: string) => `${fromId}-os`;
export function previewUpgrade(data: AppData, fromId: string): UpgradePreview | undefined {
  const a = data.access;
  const from = clientById(data, fromId);
  if (!a || !from) return undefined;
  const toId = upgradeTargetId(fromId);
  const pre = a.memberUsers.filter((m) => m.clientId === toId && m.preCreatedBy);
  const people = a.memberUsers.filter((m) => m.clientId === fromId && m.status === "active");
  const rows: UpgradeRow[] = people.map((m) => {
    const sameLwa = pre.find(
      (p) =>
        (p.lwaId && p.lwaId === m.lwaId) ||
        (!p.lwaId && norm(p.email) === norm(m.email) && p.distinctFrom !== m.id),
    );
    const sameEmailOnly = pre.find(
      (p) => norm(p.email) === norm(m.email) && p.lwaId !== m.lwaId && p.distinctFrom !== m.id,
    );
    const role = ROLE_LABEL[m.role];
    const before = `${from.name} on the member benefit · ${EDITION_LABEL[from.edition]} · ${role} · signs in with ${m.signIn}`;
    const after = `${from.name} (Broker OS) · ${EDITION_LABEL.pro} · ${role} · same Lone Wolf Account, same sign-in`;
    if (!m.lwaId && sameEmailOnly)
      return {
        user: m,
        before,
        after,
        account: "matched",
        note: "Never claimed an account here, and onboarding already set one up on this email: they get that one, not a second.",
      };
    if (!m.lwaId)
      return {
        user: m,
        before,
        after,
        account: "none",
        note: "Never claimed an account: gets the same invitation flow as today, into the new client.",
      };
    if (sameEmailOnly && sameEmailOnly.lwaId)
      return {
        user: m,
        before,
        after,
        account: "conflict",
        note: "Onboarding already set this email up with a different account. Confirm which account is theirs before the upgrade runs.",
      };
    if (sameLwa)
      return {
        user: m,
        before,
        after,
        account: "matched",
        note: "Already set up by onboarding with this same account: matched, not duplicated.",
      };
    return {
      user: m,
      before,
      after,
      account: "kept",
      note: "Keeps their account and sign-in; their association membership and member benefits stay as they are.",
    };
  });
  const conflicts = rows.filter((r) => r.account === "conflict").length;
  const done = Boolean(from.upgradedTo);
  const blockers = [
    ...(done ? ["Already upgraded."] : []),
    ...(conflicts
      ? [`${conflicts} account conflict${conflicts > 1 ? "s" : ""} to resolve first.`]
      : []),
  ];
  return {
    from,
    to: { id: toId, name: `${from.name} (Broker OS)` },
    rows,
    offices: a.memberOffices.filter((o) => o.clientId === fromId).length,
    transactions: a.memberTx.filter((t) => t.clientId === fromId).length,
    accountsNow: (data.lwa?.accounts ?? []).length,
    conflicts,
    done,
    blockers,
  };
}

// ---------- memberships of a person, edition first (feature edition-access) ----------
export function membershipsOf(
  data: AppData,
  personId: string,
): Array<{ client: string; edition: Edition; role: string; how: string }> {
  const out: Array<{ client: string; edition: Edition; role: string; how: string }> = [];
  const u = summitUser(data, personId);
  if (u)
    out.push({
      client: CLIENT_NAME,
      edition: "pro",
      role: roleOfUser(data, u.id)?.name ?? ROLE_LABEL[u.roleId],
      how: "Summit's own Broker OS client",
    });
  const personal = (data.personalTransactions ?? []).some((t) => t.agentId === personId);
  out.push({
    client: "Personal",
    edition: "agent",
    role: "Owner",
    how: personal ? "Their own client, their own transactions" : "Their own client (empty)",
  });
  return out;
}

export { lwaNow };

/** What permissions.ts mirrors (office memberships and supported agents, by persona). */
export function accessMirror(data: AppData) {
  const offices: Record<string, string[]> = {};
  const supports: Record<string, string[]> = {};
  const scopes: Record<string, Scope> = {};
  const left = (data.access?.archives ?? [])
    .filter((x) => x.forPersonId && archiveFor(data, x.txId, x.forPersonId))
    .map((x) => `${x.txId}:${x.forPersonId}`);
  if (!data.access || !data.lwa) return { offices, supports, scopes, left };
  for (const u of data.lwa.users) {
    if (!u.personId || u.status !== "active") continue;
    offices[u.personId] = [...u.officeIds];
    const s = supportedAgents(data, u.id).map((x) => x.personId);
    if (s.length) supports[u.personId] = s;
    const r = roleOfUser(data, u.id);
    if (r) scopes[u.personId] = r.scope;
  }
  return { offices, supports, scopes, left };
}
