/**
 * Phase 5 (user-setup-invite, sso-auto-create, migration-auto-create): where a brokerage sets people up. Role and
 * offices first, then the invitation; a funnel that names who is stuck and why; sign-in providers; and the people a
 * legacy product brought over, who need no invitation. A Platform page, not a Broker OS one.
 */
import { createContext, useContext, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ExternalLink, MailPlus, ShieldCheck, UserPlus, Users as UsersIcon } from "lucide-react";
import { toast } from "sonner";
import { FoundationShell } from "@/components/foundation/FoundationShell";
import { Btn, Card, Chip, EmptyState, PageHeader, Segmented, Select, Stat, type Tone } from "@/components/kit";
import { createUser, deactivateUser, reactivateUser, revokeInvitation, sendInvitation, setAutoInvite, setUserAccess, updateIdp, type Res } from "@/domain/actions";
import { canManageUser, currentInvitation, funnel, grantableRoles, invitationExpiresAt, manageableOffices, migrationRows, STAGE_LABEL, stuckReason, userStage, type UserStage } from "@/domain/lwa";
import { can, ROLE_LABEL } from "@/domain/permissions";
import { SSO_PRESETS } from "@/domain/seed.5";
import { useActor, useData } from "@/domain/store";
import type { PlatformUser, RoleId } from "@/domain/types";
import { TraceTag } from "@/trace/TraceUI";
import { AccessDrawer, FeedTab, OfficesTab, ProductsTab, RolesTab, TeamsTab, accessRowSummary } from "@/components/access/AccessAdmin";

/** Phase 6: opens a person's access drawer from any tab. */
const OpenAccess = createContext<(userId: string) => void>(() => {});
type Tab = "people" | "roles" | "products" | "offices" | "teams" | "feed" | "providers" | "migration";
const TABS: Tab[] = ["people", "roles", "products", "offices", "teams", "feed", "providers", "migration"];

export const Route = createFileRoute("/users")({
  head: () => ({ meta: [{ title: "Users | Summit Realty Group" }] }),
  validateSearch: (s: Record<string, unknown>): { tab?: string } => (typeof s["tab"] === "string" ? { tab: s["tab"] } : {}),
  component: UsersPage,
});

const STAGE_TONE: Record<UserStage, Tone> = { pending: "warn", invited: "info", opened: "info", expired: "urgent", active: "ok", deactivated: "muted", "waiting-first-sign-in": "info", "needs-admin": "urgent" };
const say = (r: Res, done: string) => (r.ok ? toast.success(done) : toast.error(r.error));
const inputCls = "h-9 w-full rounded-lg border border-border bg-surface px-3 text-sm outline-none focus:ring-2 focus:ring-ring/30";

function UsersPage() {
  const data = useData();
  const actor = useActor();
  const { tab: tabParam } = Route.useSearch();
  const [tab, setTab] = useState<Tab>(TABS.includes(tabParam as Tab) ? (tabParam as Tab) : "people");
  const [openUser, setOpenUser] = useState<string | undefined>();
  if (!can(actor, "users.manage") || !data.lwa)
    return (
      <FoundationShell>
        <EmptyState title="Users" body="Only a managing broker or an office manager sets people up. Switch persona to Melissa or Marcus." />
      </FoundationShell>
    );
  const f = funnel(data);
  return (
    <FoundationShell wide>
      <PageHeader
        eyebrow="Administration"
        icon={UsersIcon}
        title="Users"
        subtitle="Set people up with a role and offices, and see who has made it in. The Lone Wolf Account is the person's own; what you manage here is their membership in Summit Realty Group."
        actions={<TraceTag id="user-setup-invite" />}
      />
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Active" value={f.active} tone="ok" />
        <Stat label="On the way in" value={f.onTheWay} tone="info" hint="Invited, or ready for first sign-in" />
        <Stat label="Stuck" value={f.stuck} tone={f.stuck ? "urgent" : "default"} hint="Someone has to do something" />
        <Stat label="Deactivated" value={f.deactivated} />
      </div>
      <div className="mb-4">
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: "people", label: "People", count: f.total },
            ...(data.access
              ? ([
                  { value: "roles", label: "Roles", count: data.access.roles.filter((r) => r.clientId === "summit").length },
                  { value: "products", label: "Products & seats" },
                  { value: "offices", label: "Offices", count: data.offices.filter((o) => !o.inactive).length },
                  { value: "teams", label: "Teams & assistants" },
                  { value: "feed", label: "Roster feed" },
                ] as const)
              : []),
            { value: "providers", label: "Sign-in providers", count: data.lwa.idps.length },
            { value: "migration", label: "Brought over", count: data.lwa.users.filter((u) => u.legacy).length },
          ]}
        />
      </div>
      <OpenAccess.Provider value={setOpenUser}>
      {tab === "people" && <People />}
      {tab === "roles" && <RolesTab />}
      {tab === "products" && <ProductsTab onOpen={setOpenUser} />}
      {tab === "offices" && <OfficesTab />}
      {tab === "teams" && <TeamsTab />}
      {tab === "feed" && <FeedTab />}
      {tab === "providers" && <Providers />}
      {tab === "migration" && <Migration />}
      </OpenAccess.Provider>
      <AccessDrawer userId={openUser} onClose={() => setOpenUser(undefined)} />
    </FoundationShell>
  );
}

function People() {
  const data = useData();
  const actor = useActor();
  const lwa = data.lwa!;
  const roles = grantableRoles(actor);
  const offices = manageableOffices(data, actor);
  const [filter, setFilter] = useState<"all" | "stuck" | "way" | "active" | "off">("stuck");
  const [form, setForm] = useState({ firstName: "", lastName: "", email: "", roleId: "agent" as RoleId, officeId: offices[0] ?? "", invite: lwa.settings.autoInvite });
  const [fixing, setFixing] = useState<Record<string, string>>({});
  const rows = useMemo(() => {
    const all = lwa.users.map((u) => ({ u, stage: userStage(data, u), stuck: stuckReason(data, u) }));
    const pick = all.filter((r) => (filter === "all" ? true : filter === "stuck" ? r.stuck : filter === "way" ? ["invited", "opened", "waiting-first-sign-in"].includes(r.stage) && !r.stuck : filter === "active" ? r.stage === "active" : r.stage === "deactivated"));
    return pick.sort((a, b) => Number(Boolean(b.stuck)) - Number(Boolean(a.stuck)) || a.u.lastName.localeCompare(b.u.lastName));
  }, [data, lwa.users, filter]);
  const officeName = (id: string) => data.offices.find((o) => o.id === id)?.name ?? id;
  const add = () => {
    const r = createUser({ firstName: form.firstName, lastName: form.lastName, email: form.email, roleId: form.roleId, officeIds: [form.officeId], sendInvite: form.invite });
    if (!r.ok) return void toast.error(r.error);
    toast.success(r.invited ? `Invitation sent to ${form.email.trim().toLowerCase()}` : "Added. Not invited yet.");
    setForm({ ...form, firstName: "", lastName: "", email: "" });
    setFilter("all");
  };
  return (
    <div className="grid gap-4 xl:grid-cols-[340px_1fr]">
      <div className="space-y-4">
        <Card title={<span className="flex items-center gap-2"><UserPlus className="size-4 text-primary" /> Add a person</span>}>
          <form
            className="space-y-2.5"
            onSubmit={(e) => {
              e.preventDefault();
              add();
            }}
          >
            <div className="grid grid-cols-2 gap-2">
              <input aria-label="First name" placeholder="First name" className={inputCls} value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} />
              <input aria-label="Last name" placeholder="Last name" className={inputCls} value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} />
            </div>
            <input aria-label="Email" type="email" placeholder="Email" className={inputCls} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            <div className="flex flex-wrap gap-2">
              <Select label="Role" value={form.roleId} onChange={(v) => setForm({ ...form, roleId: v })} options={roles.map((r) => ({ value: r, label: ROLE_LABEL[r] }))} />
              <Select label="Office" value={form.officeId} onChange={(v) => setForm({ ...form, officeId: v })} options={offices.map((o) => ({ value: o, label: officeName(o) }))} />
            </div>
            <p className="text-xs text-muted-foreground">
              {actor.role === "broker" ? "You can give any role in any office." : `You can give roles up to ${ROLE_LABEL[actor.role]} in ${officeName(actor.officeId)}.`}
            </p>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={form.invite} onChange={(e) => setForm({ ...form, invite: e.target.checked })} /> Send the invitation now
            </label>
            <Btn type="submit">
              <MailPlus className="size-4" /> {form.invite ? "Add and invite" : "Add without inviting"}
            </Btn>
            <p className="text-xs text-muted-foreground">
              One invitation works for everyone. If the person already has a Lone Wolf Account they sign in and connect it; if not, they create one in one step. You don't need to know which.
            </p>
          </form>
        </Card>
        <Card title="Setting">
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1" checked={lwa.settings.autoInvite} onChange={(e) => say(setAutoInvite(e.target.checked), e.target.checked ? "People are invited as soon as they are added" : "People are added without an invitation")} />
            <span>
              Invite people as soon as they are added
              <span className="block text-xs text-muted-foreground">Off: people wait under "Not invited yet" until you send it, and show as stuck.</span>
            </span>
          </label>
        </Card>
      </div>
      <Card
        pad={false}
        title="People"
        action={
          <Segmented
            value={filter}
            onChange={setFilter}
            options={[
              { value: "stuck", label: "Stuck", count: lwa.users.filter((u) => stuckReason(data, u)).length },
              { value: "way", label: "On the way" },
              { value: "active", label: "Active" },
              { value: "off", label: "Deactivated" },
              { value: "all", label: "All" },
            ]}
          />
        }
      >
        {rows.length === 0 ? (
          <EmptyState title={filter === "stuck" ? "Nobody is stuck" : "Nobody here"} />
        ) : (
          <ul className="divide-y divide-border">
            {rows.map(({ u, stage, stuck }) => (
              <UserRow key={u.id} u={u} stage={stage} stuck={stuck} fixing={fixing[u.id]} setFixing={(v) => setFixing({ ...fixing, [u.id]: v })} />
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

function UserRow({ u, stage, stuck, fixing, setFixing }: { u: PlatformUser; stage: UserStage; stuck: string | undefined; fixing: string | undefined; setFixing: (v: string) => void }) {
  const data = useData();
  const actor = useActor();
  const lwa = data.lwa!;
  const mine = canManageUser(data, actor, u);
  const inv = currentInvitation(lwa, u.id);
  const roles = grantableRoles(actor);
  const offices = manageableOffices(data, actor);
  const officeName = (id: string) => data.offices.find((o) => o.id === id)?.name ?? id;
  const joined = u.status === "active" || u.status === "deactivated";
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3 text-sm" data-user={u.id}>
      <div className="min-w-[200px] flex-1">
        <p className="font-medium text-foreground">
          {u.firstName} {u.lastName}
          {u.personId === actor.id && <span className="ml-1 text-xs font-normal text-muted-foreground">(you)</span>}
        </p>
        <p className="truncate text-xs text-muted-foreground">{u.email ?? "No email"}</p>
        {stuck && <p className="mt-0.5 text-xs font-medium text-urgent">{stuck}</p>}
        {stage === "invited" || stage === "opened" ? <p className="mt-0.5 text-xs text-muted-foreground">Invited {inv?.createdAt.slice(0, 10)} · link works until {inv ? invitationExpiresAt(inv).slice(0, 10) : ""}</p> : null}
      </div>
      <div className="flex items-center gap-2">
        {data.access ? (
          <AccessSummary u={u} mine={mine} />
        ) : mine && u.status !== "deactivated" ? (
          <>
            <Select label={`Role for ${u.firstName}`} value={u.roleId} onChange={(v) => say(setUserAccess(u.id, v, u.officeIds), `${u.firstName} is now ${ROLE_LABEL[v]}`)} options={(roles.includes(u.roleId) ? roles : [u.roleId, ...roles]).map((r) => ({ value: r, label: ROLE_LABEL[r] }))} />
            <Select label={`Office for ${u.firstName}`} value={u.officeIds[0]!} onChange={(v) => say(setUserAccess(u.id, u.roleId, [v]), `${u.firstName} moved to ${officeName(v)}`)} options={offices.map((o) => ({ value: o, label: officeName(o) }))} />
          </>
        ) : (
          <span className="text-xs text-muted-foreground">
            {ROLE_LABEL[u.roleId]} · {u.officeIds.map(officeName).join(", ")}
          </span>
        )}
      </div>
      <Chip tone={STAGE_TONE[stage]}>{STAGE_LABEL[stage]}</Chip>
      <div className="flex flex-wrap items-center gap-1.5">
        {mine && stage === "needs-admin" && (
          <>
            <input aria-label={`Own email for ${u.firstName}`} placeholder="Their own email" className={`${inputCls} h-8 w-48`} value={fixing ?? ""} onChange={(e) => setFixing(e.target.value)} />
            <Btn size="sm" onClick={() => say(sendInvitation(u.id, fixing ?? ""), `Fixed. Invitation sent to ${u.firstName}`)}>
              Save and invite
            </Btn>
          </>
        )}
        {mine && !joined && (!u.legacy || inv) && stage !== "needs-admin" && (
          <Btn size="sm" variant={stage === "pending" || stage === "expired" ? "primary" : "outline"} onClick={() => say(sendInvitation(u.id), stage === "pending" ? "Invitation sent" : "New invitation sent. The old link no longer works.")}>
            {stage === "pending" ? "Send invitation" : "Send again"}
          </Btn>
        )}
        {mine && (stage === "invited" || stage === "opened") && (
          <Btn size="sm" variant="ghost" onClick={() => say(revokeInvitation(u.id), "Invitation withdrawn")}>
            Withdraw
          </Btn>
        )}
        {inv && !joined && (
          <Link to="/lwa" search={{ flow: "invite", i: inv.id }} className="inline-flex items-center gap-1 text-xs text-primary hover:underline" title="Prototype: open the link as if it had been copied (no mail token)">
            Open copied link <ExternalLink className="size-3" />
          </Link>
        )}
        {mine && u.status === "active" && u.personId !== actor.id && (
          <Btn size="sm" variant="ghost" onClick={() => say(deactivateUser(u.id), `${u.firstName}'s membership ended. Their Lone Wolf Account stays theirs.`)}>
            Deactivate
          </Btn>
        )}
        {mine && u.status === "deactivated" && (
          <Btn size="sm" variant="ghost" onClick={() => say(reactivateUser(u.id), `${u.firstName} is back`)}>
            Reactivate
          </Btn>
        )}
      </div>
    </li>
  );
}

function Providers() {
  const data = useData();
  const actor = useActor();
  const lwa = data.lwa!;
  const mayEdit = can(actor, "idp.manage");
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {lwa.idps.map((idp) => (
        <Card key={idp.id} title={idp.name} action={<><Chip tone={idp.kind === "system" ? "info" : "brand"}>{idp.kind === "system" ? "Lone Wolf product" : "Outside provider"}</Chip><TraceTag id={idp.kind === "system" ? "migration-auto-create" : "sso-auto-create"} /></>}>
          <p className="text-sm text-muted-foreground">
            {idp.kind === "system" ? `People who sign in to ${idp.name} arrive already signed in by Lone Wolf.` : `Signs in people on ${idp.domains.map((d) => `@${d}`).join(", ") || "no domains yet"} and sends them to Lone Wolf.`}
          </p>
          <div className="mt-3 space-y-3 text-sm">
            <label className="flex items-start gap-2">
              <input type="checkbox" className="mt-1" disabled={!mayEdit} checked={idp.autoCreate} onChange={(e) => say(updateIdp(idp.id, { autoCreate: e.target.checked }), "Saved")} />
              <span>
                Create the Lone Wolf Account automatically
                <span className="block text-xs text-muted-foreground">
                  On: a new person is set up from their sign-in with no form, no password and no invitation{idp.kind === "external" ? ", only for addresses on the domains above" : ", only for people you brought over"}. Off: they see the create form with the email filled in.
                </span>
              </span>
            </label>
            <div>
              <p className="font-medium">When the person already has a Lone Wolf Account</p>
              <div className="mt-1.5 space-y-1.5">
                <label className="flex items-start gap-2">
                  <input type="radio" className="mt-1" name={`ex-${idp.id}`} disabled={!mayEdit} checked={idp.onExisting === "confirm"} onChange={() => say(updateIdp(idp.id, { onExisting: "confirm" }), "Saved")} />
                  <span>
                    Ask them to confirm it's theirs <Chip tone="ok">Default</Chip>
                    <span className="block text-xs text-muted-foreground">Password, or a code where a code is safe proof. Once. Nothing is connected until they do.</span>
                  </span>
                </label>
                {idp.kind === "system" ? (
                  <label className="flex items-start gap-2">
                    <input type="radio" className="mt-1" name={`ex-${idp.id}`} disabled={!mayEdit} checked={idp.onExisting === "auto-verified"} onChange={() => say(updateIdp(idp.id, { onExisting: "auto-verified" }), "Saved")} />
                    <span>
                      Connect automatically when the legacy email was verified <Chip tone="warn">Open question</Chip>
                      <span className="block text-xs text-muted-foreground">Fewer steps for migrated users (today's behaviour), and they are told by email. Whether this is safe enough is not decided: see the trace.</span>
                    </span>
                  </label>
                ) : (
                  <p className="flex items-start gap-2 text-xs text-muted-foreground">
                    <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-ok" /> An outside provider can never connect to an existing account without the person confirming. There is no setting to turn that off.
                  </p>
                )}
              </div>
            </div>
            {!mayEdit && <p className="text-xs text-muted-foreground">Only a managing broker changes these.</p>}
            <Link to="/lwa" search={{ flow: "sso", idp: idp.id }} className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
              Try a sign-in through {idp.name} <ExternalLink className="size-3.5" />
            </Link>
          </div>
        </Card>
      ))}
    </div>
  );
}

function Migration() {
  const data = useData();
  const rows = migrationRows(data);
  // "Ready" covers both a new account and an existing one: which it is isn't the admin's to know (critic X7).
  const tone: Record<string, Tone> = { "signed-in": "ok", "ready-auto-create": "info", "will-confirm": "info", "needs-code": "warn", "needs-admin": "urgent", invited: "info" };
  const label: Record<string, string> = { "signed-in": "In", "ready-auto-create": "Ready", "will-confirm": "Ready", "needs-code": "One code", "needs-admin": "Needs you", invited: "Invited" };
  return (
    <Card pad={false} title="Brought over from TransactionDesk (batch td-2026-10)" action={<TraceTag id="migration-auto-create" />}>
      <p className="px-5 pb-3 text-sm text-muted-foreground">
        These people were copied over with their role and office. None of them gets an invitation or has to create anything: the Lone Wolf Account is made the first time they sign in. The few who need something are listed with what.
      </p>
      <ul className="divide-y divide-border">
        {rows.map((r) => {
          const preset = SSO_PRESETS.find((p) => p.assertion.subject === r.user.legacy!.subject);
          return (
            <li key={r.user.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 text-sm">
              <div className="min-w-[200px] flex-1">
                <p className="font-medium">
                  {r.user.firstName} {r.user.lastName}
                </p>
                <p className="text-xs text-muted-foreground">{r.user.email}</p>
              </div>
              <Chip tone={tone[r.state]!}>{label[r.state]}</Chip>
              <p className="min-w-[260px] flex-[2] text-xs text-muted-foreground">{r.note}</p>
              {preset && r.state !== "signed-in" && (
                <Link to="/lwa" search={{ flow: "sso", idp: preset.idpId, p: preset.id }} className="inline-flex items-center gap-1 text-xs text-primary hover:underline">
                  First sign-in as {r.user.firstName} <ExternalLink className="size-3" />
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

function AccessSummary({ u, mine }: { u: PlatformUser; mine: boolean }) {
  const data = useData();
  const open = useContext(OpenAccess);
  const sum = accessRowSummary(data, u);
  const officeName = (id: string) => data.offices.find((o) => o.id === id)?.name ?? id;
  return (
    <span className="flex items-center gap-2">
      <span className="text-xs text-muted-foreground">
        <span className="font-medium text-foreground">{sum.role}</span> · {u.officeIds.map(officeName).join(" + ")}
        <span className="block">{sum.products.join(", ")}</span>
      </span>
      {mine && u.status !== "deactivated" && (
        <Btn size="sm" variant="outline" onClick={() => open(u.id)}>
          Access
        </Btn>
      )}
    </span>
  );
}
