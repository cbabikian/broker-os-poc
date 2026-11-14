/**
 * Phase 6 writes: roles, products, offices, teams, assistants, the roster feed and the upgrade. Every write runs on a
 * copy and is committed only if the invariants still hold (seats within licences, identity in step, nobody orphaned):
 * a refused write changes nothing (critic P13). Admin writes follow the signed-in account (phase 5 X9).
 */
import { getState, update, type State } from "./store";
import { can, ROLE_LABEL } from "./permissions";
import {
  CLIENT_NAME,
  ROLE_RANK,
  canManageUser,
  identityProblems,
  isLastBroker,
  lwaNow,
  manageableOffices,
} from "./lwa";
import {
  archiveFor,
  clientById,
  mayGiveRole,
  officeName,
  personOfUser,
  planFeedSync,
  previewMove,
  previewUpgrade,
  PRODUCT_LABEL,
  productsOf,
  roleOfUser,
  SCOPE_LABEL,
  seatUse,
  licence,
  seatViolations,
  SUMMIT,
  upgradeTargetId,
  userById,
} from "./access";
import type {
  AccessData,
  ArchiveCopy,
  Person,
  ProductId,
  RoleDef,
  RoleId,
  Scope,
  Src,
  Transaction,
} from "./types";

export type AccessRes<T = object> = ({ ok: true } & T) | { ok: false; error: string };
const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });

/** Apply on a copy, check every invariant, then commit; otherwise nothing changes. */
function write<T>(fn: (s: State, a: AccessData, now: string) => AccessRes<T>): AccessRes<T> {
  let r: AccessRes<T> = fail("Nothing happened");
  update((s) => {
    if (!s.data.access || !s.data.lwa) return void (r = fail("Phase 6 data is not loaded"));
    const before = structuredClone(s.data);
    const res = fn(s, s.data.access, lwaNow(s.data));
    if (!res.ok) {
      s.data = before;
      r = res;
      return;
    }
    const seats = seatViolations(s.data);
    const ids = [...identityProblems(s.data), ...accessProblems(s.data)];
    if (seats.length || ids.length) {
      s.data = before;
      r = fail(
        seats.length
          ? `Not enough seats: ${seats.join("; ")}.`
          : `That would leave the data inconsistent: ${ids[0]}.`,
      );
      return;
    }
    r = res;
  });
  return r;
}
/** Invariants beyond seats (critic X1, X5): a managing broker remains; nobody holds two records in one client. */
function accessProblems(d: State["data"]): string[] {
  const out: string[] = [];
  if (!d.lwa!.users.some((u) => u.status === "active" && u.roleId === "broker"))
    out.push("nobody would be left as a managing broker");
  const seen = new Set<string>();
  const byEmail = new Map<string, string>();
  for (const m of d.access!.memberUsers) {
    // Build critic N3: the same email twice in one brokerage is a duplicate unless the broker said they're different people.
    const e = `${m.clientId}|${m.email.toLowerCase()}`;
    const other = byEmail.get(e);
    const otherRec = other ? d.access!.memberUsers.find((x) => x.id === other) : undefined;
    if (other && m.distinctFrom !== other && otherRec?.distinctFrom !== m.id)
      out.push(`${m.firstName} ${m.lastName} would be in the same brokerage twice`);
    byEmail.set(e, m.id);
    if (!m.lwaId) continue;
    const k = `${m.clientId}|${m.lwaId}`;
    if (seen.has(k))
      out.push(
        `one account would have two memberships in the same brokerage (${m.firstName} ${m.lastName})`,
      );
    seen.add(k);
  }
  return out;
}
const next = (a: AccessData, p: string) => `${p}-${(++a.seq).toString(36)}`;
/** The persona in view, only while the signed-in account is theirs. */
function actor(s: State): Person | undefined {
  const p = s.data.people.find((x) => x.id === s.session.actorId && !x.inactive);
  const acc = s.data.lwa?.accounts.find((x) => x.id === s.data.lwa?.session?.lwaId);
  return p && acc?.personId === p.id ? p : undefined;
}
const by = (p: Person, now: string, locked = false): Src => ({
  by: "person",
  who: p.name,
  at: now,
  ...(locked ? { locked } : {}),
});
function ensure(a: AccessData, s: State, userId: string) {
  const u = userById(s.data, userId);
  if (!u) return undefined;
  a.users[userId] ??= {
    userId,
    roleId: `role-${u.roleId}`,
    roleSrc: { by: "seed", at: lwaNow(s.data) },
    officeSrc: Object.fromEntries(u.officeIds.map((o) => [o, { by: "seed", at: lwaNow(s.data) }])),
    adds: [],
    removes: [],
  };
  return a.users[userId]!;
}
function managed(s: State, userId: string): { a: Person; ok: true } | { ok: false; error: string } {
  const a = actor(s);
  const u = userById(s.data, userId);
  if (!a || !can(a, "users.manage"))
    return fail("Only a managing broker or an office manager sets people up.");
  if (!u) return fail("No such person.");
  if (!canManageUser(s.data, a, u))
    return fail("This person is outside the roles or offices you manage.");
  return { a, ok: true };
}
const mirrorPerson = (s: State, userId: string) => {
  const u = userById(s.data, userId);
  const p = personOfUser(s.data, userId);
  if (!u || !p) return;
  p.role = u.roleId;
  if (!p.title.includes("·") && p.id !== "mia") p.title = ROLE_LABEL[u.roleId];
  p.officeId = u.officeIds[0] ?? p.officeId;
};

// ---------- roles ----------
export function assignRole(userId: string, roleId: string): AccessRes {
  return write((s, a, now) => {
    const m = managed(s, userId);
    if (!m.ok) return m;
    const role = a.roles.find((r) => r.id === roleId && r.clientId === SUMMIT);
    if (!role) return fail("No such role.");
    const no = mayGiveRole(s.data, m.a, role);
    if (no) return fail(no);
    const u = userById(s.data, userId)!;
    if (isLastBroker(s.data.lwa!, u) && role.base !== "broker")
      return fail("This is the only managing broker. Make someone else a managing broker first.");
    const ua = ensure(a, s, userId)!;
    ua.roleId = role.id;
    ua.roleSrc = by(m.a, now);
    u.roleId = role.base;
    mirrorPerson(s, userId);
    return { ok: true };
  });
}
export interface RoleInput {
  name: string;
  base: RoleId;
  scope: Scope;
  defaults: ProductId[];
}
export function createRole(input: RoleInput): AccessRes<{ roleId: string }> {
  return write((s, a, now) => {
    const p = actor(s);
    if (!p || !can(p, "roles.manage")) return fail("Only a managing broker creates roles.");
    if (!input.name.trim()) return fail("Name the role.");
    if (
      a.roles.some(
        (r) =>
          r.clientId === SUMMIT && r.name.trim().toLowerCase() === input.name.trim().toLowerCase(),
      )
    )
      return fail("A role with that name exists.");
    const no = mayGiveRole(s.data, p, {
      id: "",
      clientId: SUMMIT,
      name: input.name,
      base: input.base,
      scope: input.scope,
      defaults: input.defaults,
      locked: false,
      src: by(p, now),
    });
    if (no) return fail(no);
    const id = next(a, "role");
    const defaults: ProductId[] = input.defaults.includes("transact")
      ? [...input.defaults]
      : ["transact", ...input.defaults];
    a.roles.push({
      id,
      clientId: SUMMIT,
      name: input.name.trim(),
      base: input.base,
      scope: input.scope,
      defaults,
      locked: false,
      src: by(p, now),
    });
    return { ok: true, roleId: id };
  });
}
/** Editing a role shows what it does to everyone on it; seats are checked for all of them (critic P13). */
export function updateRole(roleId: string, patch: Partial<RoleInput>): AccessRes {
  return write((s, a, now) => {
    const p = actor(s);
    const role = a.roles.find((r) => r.id === roleId);
    if (!p || !can(p, "roles.manage")) return fail("Only a managing broker edits roles.");
    if (!role || role.locked)
      return fail("Templates can't be edited. Create a role from one instead.");
    if (patch.name !== undefined) {
      if (!patch.name.trim()) return fail("Name the role.");
      if (
        a.roles.some(
          (r) =>
            r.id !== roleId &&
            r.clientId === SUMMIT &&
            r.name.trim().toLowerCase() === patch.name!.trim().toLowerCase(),
        )
      )
        return fail("A role with that name exists.");
    }
    if (patch.defaults && !patch.defaults.includes("transact"))
      return fail("Broker OS includes Transact for everyone."); // D18
    Object.assign(role, {
      ...patch,
      ...(patch.name ? { name: patch.name.trim() } : {}),
      src: by(p, now),
    });
    if (patch.base)
      for (const u of s.data.lwa!.users)
        if (a.users[u.id]?.roleId === roleId) {
          u.roleId = role.base;
          mirrorPerson(s, u.id);
        }
    return { ok: true };
  });
}
export function deleteRole(roleId: string): AccessRes {
  return write((s, a) => {
    const p = actor(s);
    const role = a.roles.find((r) => r.id === roleId);
    if (!p || !can(p, "roles.manage") || !role || role.locked)
      return fail("Only an unused custom role can be deleted.");
    if (
      Object.values(a.users).some(
        (u) => u.roleId === roleId && userById(s.data, u.userId)?.status !== "deactivated",
      )
    )
      return fail("People still have this role. Give them another one first.");
    a.roles = a.roles.filter((r) => r.id !== roleId);
    return { ok: true };
  });
}
/** What a role edit would do: who gains or loses which product, and the seats after (no write). */
export function roleEditImpact(roleId: string, defaults: ProductId[]) {
  const d = getState().data;
  const role = d.access?.roles.find((r) => r.id === roleId);
  if (!role) return [];
  const people = (d.lwa?.users ?? []).filter(
    (u) => u.status === "active" && roleOfUser(d, u.id)?.id === roleId,
  );
  const gained = defaults.filter((x) => !role.defaults.includes(x));
  return gained.map((p) => {
    const l = licence(d, p);
    const newUsers = people.filter((u) => !productsOf(d, u.id).some((x) => x.product === p)).length;
    return { product: p, adds: newUsers, after: seatUse(d, p) + newUsers, seats: l?.seats ?? null };
  });
}

// ---------- products per person ----------
export function setProduct(userId: string, product: ProductId, on: boolean): AccessRes {
  return write((s, a, now) => {
    const m = managed(s, userId);
    if (!m.ok) return m;
    if (
      on &&
      m.a.role !== "broker" &&
      !productsOf(
        s.data,
        (s.data.lwa!.users.find((u) => u.personId === m.a.id) ?? { id: "" }).id,
      ).some((x) => x.product === product)
    )
      return fail(`You can't give ${PRODUCT_LABEL[product]}.`);
    if (!a.licences.some((l) => l.clientId === SUMMIT && l.product === product))
      return fail(`${CLIENT_NAME} has no ${PRODUCT_LABEL[product]} licence.`);
    if (product === "transact" && !on)
      return fail(
        "Broker OS includes Transact for everyone: it can't be taken away from one person.", // D18
      );
    const ua = ensure(a, s, userId)!;
    const fromRole = roleOfUser(s.data, userId)?.defaults.includes(product);
    ua.adds = ua.adds.filter((x) => x.product !== product);
    ua.removes = ua.removes.filter((x) => x.product !== product);
    if (on && !fromRole) ua.adds.push({ product, src: by(m.a, now) });
    if (!on && fromRole) ua.removes.push({ product, src: by(m.a, now) });
    return { ok: true };
  });
}

// ---------- offices ----------
function archive(
  a: AccessData,
  s: State,
  t: Transaction,
  now: string,
  reason: string,
  target: { forPersonId?: string; forOfficeId?: string },
): ArchiveCopy {
  const docs = s.data.documents.filter((d) => d.txId === t.id).map((d) => d.name);
  const copy: ArchiveCopy = {
    id: next(a, "arc"),
    clientId: SUMMIT,
    txId: t.id,
    at: now,
    reason,
    ...target,
    snapshot: {
      address: t.address,
      ref: t.ref,
      phase: t.phase,
      status: t.status,
      price: t.price,
      docs,
      parties: t.parties.map((p) => p.name),
    },
  };
  a.archives.push(copy);
  return copy;
}
/** D16 applied to a Summit person (Broker OS includes Broker Pro, so the Broker Edition rule applies). */
function applyMove(
  s: State,
  a: AccessData,
  userId: string,
  from: string,
  to: string | null,
  makePrimary: boolean,
  src: Src,
  now: string,
): string {
  const u = userById(s.data, userId)!;
  const p = personOfUser(s.data, userId);
  const preview = previewMove(s.data, SUMMIT, userId, from, to, makePrimary);
  const ua = ensure(a, s, userId)!;
  for (const f of preview.files) {
    const t = s.data.transactions.find((x) => x.id === f.txId)!;
    if (preview.edition === "lite") {
      archive(a, s, t, now, `${p?.name ?? "The agent"} left ${officeName(s.data, from)}`, {
        forOfficeId: from,
      });
      if (to) t.officeId = to;
    } else
      archive(a, s, t, now, `Left ${officeName(s.data, from)}; the file stays with the office`, {
        forPersonId: p?.id ?? "",
      });
  }
  let offices = u.officeIds.filter((o) => o !== from);
  if (to && !offices.includes(to))
    offices = makePrimary || from === u.officeIds[0] ? [to, ...offices] : [...offices, to];
  else if (to && makePrimary) offices = [to, ...offices.filter((o) => o !== to)];
  if (!offices.length) throw new Error("A person needs at least one office.");
  u.officeIds = offices;
  delete ua.officeSrc[from];
  ua.officeRemoved = { ...(ua.officeRemoved ?? {}), [from]: src };
  if (to) {
    ua.officeSrc[to] = src;
    delete ua.officeRemoved[to];
  }
  mirrorPerson(s, userId);
  if (!preview.files.length) return "";
  return `${preview.files.length} file${preview.files.length === 1 ? "" : "s"}: ${preview.edition === "lite" ? "moved with the agent; the office keeps archive copies" : "stayed with the office; the agent has archive copies"}`;
}
export function moveOffice(
  userId: string,
  from: string,
  to: string | null,
  makePrimary = false,
): AccessRes<{ files: string }> {
  return write((s, a, now) => {
    const m = managed(s, userId);
    if (!m.ok) return m;
    const u = userById(s.data, userId)!;
    if (!u.officeIds.includes(from)) return fail("They are not in that office.");
    if (to && u.officeIds.includes(to))
      return fail(
        to === from
          ? "Pick a different office."
          : "They are already in that office: remove this one instead, or make that one primary.",
      );
    if (to && !manageableOffices(s.data, m.a).includes(to))
      return fail("You can only add people to offices you manage.");
    if (!to && u.officeIds.length === 1)
      return fail("A person needs at least one office. Move them instead.");
    if (to && s.data.offices.find((o) => o.id === to)?.inactive)
      return fail("That office is closed.");
    const files = applyMove(s, a, userId, from, to, makePrimary, by(m.a, now), now);
    return { ok: true, files };
  });
}
export function addSecondaryOffice(userId: string, officeId: string): AccessRes {
  return write((s, a, now) => {
    const m = managed(s, userId);
    if (!m.ok) return m;
    const u = userById(s.data, userId)!;
    if (u.officeIds.includes(officeId)) return fail("Already in that office.");
    if (!manageableOffices(s.data, m.a).includes(officeId))
      return fail("You can only add people to offices you manage.");
    if (s.data.offices.find((o) => o.id === officeId)?.inactive)
      return fail("That office is closed.");
    u.officeIds.push(officeId);
    const ua = ensure(a, s, userId)!;
    ua.officeSrc[officeId] = by(m.a, now);
    if (ua.officeRemoved) delete ua.officeRemoved[officeId];
    return { ok: true };
  });
}
export function lockOffice(userId: string, officeId: string, locked: boolean): AccessRes {
  return write((s, a, now) => {
    const m = managed(s, userId);
    if (!m.ok) return m;
    const ua = ensure(a, s, userId)!;
    const src = ua.officeSrc[officeId];
    if (!src || src.by !== "person")
      return fail("Only a change a person made can be locked against the feed.");
    ua.officeSrc[officeId] = { ...src, locked, who: src.who ?? m.a.name, at: now };
    return { ok: true };
  });
}
export interface OfficeInput {
  name: string;
  city: string;
  code: string;
  address?: string;
}
export function createOffice(input: OfficeInput): AccessRes<{ officeId: string }> {
  return write((s, a) => {
    const p = actor(s);
    if (!p || !can(p, "offices.manage")) return fail("Only a managing broker adds offices.");
    if (!input.name.trim() || !input.code.trim()) return fail("Give the office a name and a code.");
    if (s.data.offices.some((o) => o.code.toLowerCase() === input.code.trim().toLowerCase()))
      return fail("Another office uses that code.");
    const id = next(a, "off");
    s.data.offices.push({
      id,
      name: input.name.trim(),
      city: input.city.trim(),
      code: input.code.trim().toUpperCase(),
      ...(input.address ? { address: input.address.trim() } : {}),
    });
    return { ok: true, officeId: id };
  });
}
export function updateOffice(officeId: string, patch: Partial<OfficeInput>): AccessRes {
  return write((s) => {
    const p = actor(s);
    const o = s.data.offices.find((x) => x.id === officeId);
    if (!p || !can(p, "offices.manage") || !o) return fail("Only a managing broker edits offices.");
    Object.assign(
      o,
      Object.fromEntries(
        Object.entries(patch)
          .filter(([, v]) => v !== undefined)
          .map(([k, v]) => [k, String(v).trim()]),
      ),
    );
    return { ok: true };
  });
}
/** Refused while people or live files are in it (critic P17). */
export function closeOffice(officeId: string): AccessRes {
  return write((s) => {
    const p = actor(s);
    const o = s.data.offices.find((x) => x.id === officeId);
    if (!p || !can(p, "offices.manage") || !o)
      return fail("Only a managing broker closes offices.");
    const people = s.data.lwa!.users.filter(
      (u) => u.status === "active" && u.officeIds.includes(officeId),
    ).length;
    const files = s.data.transactions.filter(
      (t) => t.officeId === officeId && t.status === "active",
    ).length;
    if (people || files) return fail(`Move its ${people} people and ${files} live files first.`);
    o.inactive = true;
    return { ok: true };
  });
}

// ---------- teams and assistants (D17; critic P8, P9, P17) ----------
/** Critic X8: an office manager changes a team only when they manage every person on it (lead included). */
const teamsManageable = (s: State, p: Person, memberIds: string[]) =>
  can(p, "teams.manage") &&
  (p.role === "broker" ||
    memberIds.every((m) => {
      const u = userById(s.data, m);
      return Boolean(u && canManageUser(s.data, p, u));
    }));
export function createTeam(
  name: string,
  leadId: string | undefined,
  memberIds: string[],
): AccessRes<{ teamId: string }> {
  return write((s, a) => {
    const p = actor(s);
    const members = [...new Set([...(leadId ? [leadId] : []), ...memberIds])];
    if (!p || !teamsManageable(s, p, members))
      return fail(
        "Only a managing broker, or an office manager for people in their offices, sets up teams.",
      );
    if (!name.trim()) return fail("Name the team.");
    const id = next(a, "team");
    a.teams.push({
      id,
      clientId: SUMMIT,
      name: name.trim(),
      ...(leadId ? { leadId } : {}),
      memberIds: members,
    });
    return { ok: true, teamId: id };
  });
}
/** Only a broker or an office manager changes a team; a lead can't add people to see their files (critic P8). */
export function setTeamMembers(teamId: string, memberIds: string[], leadId?: string): AccessRes {
  return write((s, a) => {
    const p = actor(s);
    const t = a.teams.find((x) => x.id === teamId);
    const members = [...new Set([...(leadId ? [leadId] : []), ...memberIds])];
    if (!p || !t || !teamsManageable(s, p, [...t.memberIds, ...members]))
      return fail(
        "Only a managing broker, or an office manager for people in their offices, changes a team.",
      );
    t.memberIds = members;
    if (leadId) t.leadId = leadId;
    else delete t.leadId;
    return { ok: true };
  });
}
export function deleteTeam(teamId: string): AccessRes {
  return write((s, a) => {
    const p = actor(s);
    const t = a.teams.find((x) => x.id === teamId);
    if (!p || !t || !teamsManageable(s, p, t.memberIds))
      return fail("Only a managing broker or the office manager can remove this team.");
    a.teams = a.teams.filter((x) => x.id !== teamId);
    return { ok: true };
  });
}
/** The agent names their own assistant, or a broker does; an assistant can never grant themselves (critic P9). */
export function addAssistant(agentUserId: string, assistantUserId: string): AccessRes {
  return write((s, a, now) => {
    const p = actor(s);
    const me = s.data.lwa!.users.find((u) => u.personId === p?.id);
    if (!p || (me?.id !== agentUserId && p.role !== "broker"))
      return fail(
        "Only the agent, or a managing broker, names an assistant for the agent's files.",
      );
    if (agentUserId === assistantUserId) return fail("Pick someone else.");
    const ag = userById(s.data, agentUserId);
    const as = userById(s.data, assistantUserId);
    if (!ag || !as || ag.status !== "active" || as.status !== "active")
      return fail("Both people need to be active here.");
    if (a.delegations.some((d) => d.agentId === agentUserId && d.assistantId === assistantUserId))
      return fail("Already their assistant.");
    a.delegations.push({
      id: next(a, "del"),
      clientId: SUMMIT,
      agentId: agentUserId,
      assistantId: assistantUserId,
      grantedBy: me?.id ?? p.id,
      at: now,
    });
    return { ok: true };
  });
}
/** The agent, the assistant (stepping down) or a broker can end it. */
export function removeAssistant(delegationId: string): AccessRes {
  return write((s, a) => {
    const p = actor(s);
    const me = s.data.lwa!.users.find((u) => u.personId === p?.id);
    const d = a.delegations.find((x) => x.id === delegationId);
    if (!p || !d || (me?.id !== d.agentId && me?.id !== d.assistantId && p.role !== "broker"))
      return fail("Only the agent, the assistant or a managing broker can end this.");
    a.delegations = a.delegations.filter((x) => x.id !== delegationId);
    return { ok: true };
  });
}

// ---------- roster feed (critic P4, P5, P6, P20) ----------
/** Apply the association's next roster file. Every change is logged, including each person's change it replaced. */
export function runFeedSync(): AccessRes<{
  applied: number;
  kept: number;
  replaced: number;
  ended: number;
}> {
  return write((s, a, now) => {
    const p = actor(s);
    if (!p || p.role !== "broker")
      return fail(
        "Only a managing broker runs the feed by hand (it normally runs on its own every night).",
      );
    const plan = planFeedSync(s.data);
    const feedSrc: Src = { by: "feed", at: now };
    let applied = 0,
      kept = 0,
      replaced = 0,
      ended = 0;
    for (const line of plan) {
      const row = a.feed.find((r) => r.userId === line.userId)!;
      const entry = {
        at: now,
        clientId: line.clientId,
        userId: line.userId,
        field: line.field,
        before: line.before,
        after: line.after,
      } as const;
      if (line.clientId === SUMMIT) {
        const u = userById(s.data, line.userId)!;
        if (
          line.outcome === "end" &&
          u.roleId === "broker" &&
          !s.data.lwa!.users.some(
            (x) => x.id !== u.id && x.status === "active" && x.roleId === "broker",
          )
        ) {
          // Critic X5: never leave the brokerage without a managing broker; this one waits for a person.
          a.syncLog.push({ ...entry, outcome: "kept-last-broker" });
          kept++;
          continue;
        }
        if (line.outcome === "end") {
          // Feed deactivation wins over any lock (P5): the membership ends; seats free up.
          u.status = "deactivated";
          u.deactivatedAt = now;
          const per = personOfUser(s.data, u.id);
          if (per) per.inactive = true;
          const acc = s.data.lwa!.accounts.find((x) => x.id === u.lwaId);
          if (acc) (acc.formerClients ??= []).push({ name: CLIENT_NAME, endedAt: now });
          a.syncLog.push({ ...entry, outcome: "ended-by-feed" });
          ended++;
          continue;
        }
        if (line.outcome === "keep-locked") {
          a.syncLog.push({
            ...entry,
            outcome: "kept-locked",
            ...(line.personChange ? { personChange: line.personChange } : {}),
          });
          kept++;
          continue;
        }
        // Office changes go through the same move path, so D16 applies to the files (P6).
        const fromList = u.officeIds.filter((o) => !row.officeIds.includes(o));
        const toList = row.officeIds.filter((o) => !u.officeIds.includes(o));
        const outcomes: string[] = [];
        for (const from of fromList) {
          const to = toList.shift() ?? null;
          if (!to && u.officeIds.length === 1) continue;
          outcomes.push(applyMove(s, a, u.id, from, to, from === u.officeIds[0], feedSrc, now));
        }
        for (const to of toList) {
          u.officeIds.push(to);
          ensure(a, s, u.id)!.officeSrc[to] = feedSrc;
        }
        u.officeIds = [
          ...row.officeIds.filter((o) => u.officeIds.includes(o)),
          ...u.officeIds.filter((o) => !row.officeIds.includes(o)),
        ];
        mirrorPerson(s, u.id);
        a.syncLog.push({
          ...entry,
          outcome: line.outcome === "replace-person-change" ? "replaced-person-change" : "applied",
          ...(line.personChange ? { personChange: line.personChange } : {}),
          ...(outcomes.filter(Boolean).length
            ? { fileOutcome: outcomes.filter(Boolean).join("; ") }
            : {}),
        });
        if (line.outcome === "replace-person-change") replaced++;
        else applied++;
        continue;
      }
      // Member-benefit brokerages (Lite / Edition): the feed owns users, roles and offices.
      const mu = a.memberUsers.find((x) => x.id === line.userId)!;
      const client = clientById(s.data, mu.clientId)!;
      if (line.field === "status") {
        // Pro clients (after an upgrade) follow the Broker Edition move rule below; roles never come from the feed there.
        mu.status = "inactive";
        a.syncLog.push({ ...entry, outcome: "ended-by-feed" });
        ended++;
      } else if (line.field === "role") {
        mu.role = row.role!;
        mu.src = feedSrc;
        a.syncLog.push({ ...entry, outcome: "applied" });
        applied++;
      } else {
        const from = mu.officeIds.find((o) => !row.officeIds.includes(o))!;
        const to = row.officeIds.find((o) => !mu.officeIds.includes(o)) ?? null;
        const files = a.memberTx.filter(
          (t) => t.clientId === mu.clientId && t.agentId === mu.id && t.officeId === from,
        );
        for (const t of files) {
          if (client.edition === "lite") {
            a.archives.push({
              id: next(a, "arc"),
              clientId: mu.clientId,
              txId: t.id,
              at: now,
              reason: `${mu.firstName} ${mu.lastName} left ${officeName(s.data, from)}`,
              forOfficeId: from,
              snapshot: {
                address: t.address,
                ref: t.ref,
                phase: "",
                status: t.status,
                price: 0,
                docs: [...t.docs],
                parties: [],
              },
            });
            if (to) t.officeId = to;
          } else
            a.archives.push({
              id: next(a, "arc"),
              clientId: mu.clientId,
              txId: t.id,
              at: now,
              reason: `Left ${officeName(s.data, from)}; the file stays with the office`,
              forPersonId: mu.id,
              snapshot: {
                address: t.address,
                ref: t.ref,
                phase: "",
                status: t.status,
                price: 0,
                docs: [...t.docs],
                parties: [],
              },
            });
        }
        mu.officeIds = [...row.officeIds];
        mu.src = feedSrc;
        a.syncLog.push({
          ...entry,
          outcome: "applied",
          fileOutcome: `${files.length} file${files.length === 1 ? "" : "s"}: ${client.edition === "lite" ? "moved with the agent; the office keeps archive copies" : "stayed with the office; the agent has archive copies"}`,
        });
        applied++;
      }
    }
    a.feed = [];
    return { ok: true, applied, kept, replaced, ended };
  });
}
/** "Restore and lock": put a person's office change back the way they set it, and lock it (critic P4, X10). */
export function restoreAndLock(logIndex: number): AccessRes {
  return write((s, a, now) => {
    const m0 = a.syncLog[logIndex];
    if (!m0 || m0.outcome !== "replaced-person-change" || m0.clientId !== SUMMIT)
      return fail("Nothing to restore.");
    const m = managed(s, m0.userId);
    if (!m.ok) return m;
    const u = userById(s.data, m0.userId)!;
    const names = m0.before.split(" + ");
    const wanted = names
      .map((n) => s.data.offices.find((o) => o.name === n)?.id)
      .filter((x): x is string => Boolean(x));
    if (!wanted.length) return fail("Nothing to restore.");
    if (wanted.some((o) => s.data.offices.find((x) => x.id === o)?.inactive))
      return fail("One of those offices is closed now.");
    if (wanted.some((o) => !u.officeIds.includes(o) && !manageableOffices(s.data, m.a).includes(o)))
      return fail("You can only add people to offices you manage.");
    const ua = ensure(a, s, u.id)!;
    const lock: Src = { ...(m0.personChange ?? by(m.a, now)), locked: true, at: now };
    for (const o of wanted)
      if (!u.officeIds.includes(o)) {
        u.officeIds.push(o);
        ua.officeSrc[o] = lock;
        if (ua.officeRemoved) delete ua.officeRemoved[o];
      }
    // Build critic N2: an office dropped on restore goes through the move rule (archive copies), like any move.
    for (const o of [...u.officeIds])
      if (!wanted.includes(o)) applyMove(s, a, u.id, o, null, false, lock, now);
    for (const o of wanted) if (ua.officeSrc[o]?.by === "person") ua.officeSrc[o] = lock;
    u.officeIds = [...wanted.filter((o) => u.officeIds.includes(o))];
    mirrorPerson(s, u.id);
    a.syncLog.push({
      at: now,
      clientId: SUMMIT,
      userId: u.id,
      field: "office",
      before: m0.after,
      after: m0.before,
      outcome: "applied",
      personChange: by(m.a, now, true),
    });
    return { ok: true };
  });
}

// ---------- upgrade to Broker OS (D15, D18; critic P10, P11, P12) ----------
/** Who is acting for a member-benefit brokerage: the signed-in account, if it is an active broker there (critic X3). */
function memberBroker(s: State, clientId: string) {
  const lwaId = s.data.lwa?.session?.lwaId;
  return s.data.access?.memberUsers.find(
    (m) =>
      m.clientId === clientId &&
      m.lwaId &&
      m.lwaId === lwaId &&
      m.role === "broker" &&
      m.status === "active",
  );
}
export const actingMemberBroker = (clientId: string) => memberBroker(getState(), clientId);
/**
 * Prototype only: sign in as the brokerage's broker (their own Lone Wolf Account), the way the persona switch does for
 * Summit people. Switching persona afterwards signs back in as that persona.
 */
export function actAsMemberBroker(clientId: string): AccessRes<{ name: string }> {
  let r: AccessRes<{ name: string }> = fail("No broker here.");
  update((s) => {
    const b = s.data.access?.memberUsers.find(
      (m) => m.clientId === clientId && m.role === "broker" && m.status === "active" && m.lwaId,
    );
    if (!b || !s.data.lwa) return;
    s.data.lwa.session = { lwaId: b.lwaId!, via: "password", at: lwaNow(s.data) };
    r = { ok: true, name: `${b.firstName} ${b.lastName}` };
  });
  return r;
}
/** Onboarding set up a different account on the person's work email: their broker confirms which one is theirs. */
export function resolveUpgradeConflict(
  fromId: string,
  userId: string,
  choice: "their-account" | "different-people",
): AccessRes {
  return write((s, a) => {
    if (!memberBroker(s, fromId))
      return fail("Only the brokerage's own broker, signed in, can answer this.");
    const mu = a.memberUsers.find((x) => x.id === userId && x.clientId === fromId);
    const pre = a.memberUsers.find(
      (x) =>
        x.clientId === upgradeTargetId(fromId) &&
        x.preCreatedBy &&
        x.email.toLowerCase() === mu?.email.toLowerCase() &&
        x.lwaId !== mu?.lwaId,
    );
    if (!mu || !pre) return fail("No conflict for this person.");
    if (choice === "their-account") {
      if (!mu.lwaId)
        return fail("They have no account yet: the upgrade gives them the one onboarding made.");
      // The record points at the account they already use. The other account is left unused, never deleted here.
      pre.lwaId = mu.lwaId;
    } else pre.distinctFrom = mu.id;
    return { ok: true };
  });
}
/** Run the upgrade as the brokerage's signed-in broker. Atomic; refused if already done or if conflicts remain. */
export function runUpgrade(fromId: string): AccessRes<{ toId: string }> {
  return write((s, a, now) => {
    const pv = previewUpgrade(s.data, fromId);
    if (!pv) return fail("No such brokerage.");
    if (pv.blockers.length) return fail(pv.blockers.join(" "));
    const actingUser = memberBroker(s, fromId);
    if (!actingUser) return fail(`Only a broker of ${pv.from.name}, signed in, can upgrade it.`);
    const toId = pv.to.id;
    const accountsBefore = s.data.lwa!.accounts.length;
    const upgradeSrc: Src = {
      by: "upgrade",
      who: `${actingUser.firstName} ${actingUser.lastName}`,
      at: now,
    };
    a.clients.push({
      id: toId,
      name: pv.to.name,
      kind: "brokerage",
      edition: "pro",
      upgradedFrom: fromId,
    });
    clientById(s.data, fromId)!.upgradedTo = toId;
    let matched = 0;
    for (const m of a.memberUsers.filter((x) => x.clientId === fromId && x.status === "active")) {
      const pre = a.memberUsers.filter(
        (x) => x.clientId === toId && x.preCreatedBy && x.distinctFrom !== m.id,
      );
      // Same account, or (critic X1) no account of their own yet and one onboarding made on the same email.
      const dup =
        pre.find((x) => x.lwaId && x.lwaId === m.lwaId) ??
        pre.find((x) => (!m.lwaId || !x.lwaId) && x.email.toLowerCase() === m.email.toLowerCase());
      if (dup) {
        if (!m.lwaId && dup.lwaId) m.lwaId = dup.lwaId;
        a.memberUsers = a.memberUsers.filter((x) => x.id !== dup.id);
        matched++;
      }
      // Only the Broker Edition link moves; their association membership and member benefits stay (P10).
      m.clientId = toId;
      m.src = upgradeSrc;
    }
    for (const o of a.memberOffices.filter((x) => x.clientId === fromId)) o.clientId = toId;
    for (const t of a.memberTx.filter((x) => x.clientId === fromId)) t.clientId = toId;
    const accountsAfter = s.data.lwa!.accounts.length;
    if (accountsAfter !== accountsBefore)
      return fail("The upgrade would change how many accounts exist.");
    a.upgrades.push({
      from: fromId,
      to: toId,
      at: now,
      by: actingUser.id,
      accountsBefore,
      accountsAfter,
      people: pv.rows.length,
      transactions: pv.transactions,
      matched,
      conflicts: 0,
    });
    return { ok: true, toId };
  });
}

export { SCOPE_LABEL, archiveFor };
