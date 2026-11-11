/**
 * Phase 6 (person-products, role-scope, office-management, team-delegation, access-source, why-access): user management
 * built around the person, not the platform's role tables. One role per person per client (P15) sets the scope and the
 * default products; products are then per person, so two agents never need "Agent 1 / Agent 2" roles. Every value
 * says where it came from (a person, the roster feed, the upgrade), and every file can answer "who can see this, and why".
 */
import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  Eye,
  Lock,
  LockOpen,
  Plus,
  RefreshCw,
  Trash2,
  Users as UsersIcon,
  X as XIcon,
} from "lucide-react";
import { toast } from "sonner";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Btn, Card, Chip, EmptyState, Select } from "@/components/kit";
import * as A from "@/domain/actions";
import * as X from "@/domain/access";
import { can, ROLE_LABEL } from "@/domain/permissions";
import { manageableOffices } from "@/domain/lwa";
import { useActor, useData } from "@/domain/store";
import type {
  AppData,
  PlatformUser,
  ProductId,
  RoleId,
  Scope,
  Src,
  Transaction,
} from "@/domain/types";
import { TraceTag } from "@/trace/TraceUI";
import { cn } from "@/lib/utils";

const PRODUCTS: ProductId[] = ["transact", "authentisign", "brokeros", "backoffice", "cloudcma"];
const SCOPES: Scope[] = ["own", "offices", "all"];
const inputCls =
  "h-9 w-full rounded-lg border border-border bg-surface px-3 text-sm outline-none focus:ring-2 focus:ring-ring/30";
const say = (r: { ok: boolean; error?: string } | { ok: false; error: string }, done: string) =>
  r.ok ? toast.success(done) : toast.error((r as { error: string }).error);
export const srcText = (s: Src | undefined) =>
  !s
    ? ""
    : s.by === "feed"
      ? "from the roster feed"
      : s.by === "upgrade"
        ? "carried over by the upgrade"
        : s.by === "seed"
          ? "set at setup"
          : `set by ${s.who ?? "a person"}${s.at ? ` on ${s.at.slice(0, 10)}` : ""}`;
const nameOf = (d: AppData, userId: string) => {
  const u = X.userById(d, userId);
  return u ? `${u.firstName} ${u.lastName}` : userId;
};

export function SrcChip({ src }: { src: Src | undefined }) {
  if (!src) return null;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 text-[11px]",
        src.by === "feed" ? "text-info" : "text-muted-foreground",
      )}
      title={srcText(src)}
    >
      {src.locked && <Lock className="size-3" />}
      {srcText(src)}
      {src.locked && " · locked"}
    </span>
  );
}

// ---------- the person drawer ----------
export function AccessDrawer({
  userId,
  onClose,
}: {
  userId: string | undefined;
  onClose: () => void;
}) {
  return (
    <Sheet open={Boolean(userId)} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-[560px]">
        {userId && <PersonAccess userId={userId} />}
      </SheetContent>
    </Sheet>
  );
}

function PersonAccess({ userId }: { userId: string }) {
  const data = useData();
  const actor = useActor();
  const u = X.userById(data, userId)!;
  const a = data.access!;
  const ua = a.users[userId];
  const role = X.roleOfUser(data, userId);
  const products = X.productsOf(data, userId);
  const roles = X.rolesFor(data);
  const myOffices = manageableOffices(data, actor);
  const [addOffice, setAddOffice] = useState("");
  const [moving, setMoving] = useState<{ from: string; to: string } | undefined>();
  const p = X.personOfUser(data, userId);
  const support = X.supportedAgents(data, userId);
  const helpers = a.delegations.filter((d) => d.agentId === userId);
  const teams = a.teams.filter((t) => t.memberIds.includes(userId));
  const summit = X.clientById(data, X.SUMMIT)!;
  return (
    <div className="space-y-5">
      <SheetHeader>
        <SheetTitle>
          {u.firstName} {u.lastName}
        </SheetTitle>
        <p className="text-sm text-muted-foreground">{u.email}</p>
      </SheetHeader>

      <section className="rounded-xl border border-border bg-secondary/40 p-3 text-sm">
        <p className="font-semibold">
          {summit.name} · {X.EDITION_LABEL[summit.edition]}
        </p>
        <p className="text-xs text-muted-foreground">{X.EDITION_GIVES[summit.edition]}</p>
      </section>

      <section>
        <h3 className="mb-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Role
        </h3>
        <div className="flex flex-wrap items-center gap-2">
          <Select
            label={`Role for ${u.firstName}`}
            value={role?.id ?? ""}
            onChange={(v) =>
              say(
                A.assignRole(userId, v),
                `${u.firstName} now has ${roles.find((r) => r.id === v)?.name}`,
              )
            }
            options={roles.map((r) => ({ value: r.id, label: r.name }))}
          />
          <SrcChip src={ua?.roleSrc} />
        </div>
        {role && (
          <ul className="mt-2 space-y-0.5 text-xs text-muted-foreground">
            {X.rolePreview(data, role).map((l) => (
              <li key={l}>· {l}</li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h3 className="mb-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Products
        </h3>
        <p className="mb-2 text-xs text-muted-foreground">
          The role gives a starting set. Add or take away for this person only; the role stays the
          same for everyone else.
        </p>
        <ul className="divide-y divide-border rounded-xl border border-border">
          {PRODUCTS.map((pr) => {
            const line = products.find((x) => x.product === pr);
            const l = X.licence(data, pr);
            const removed = ua?.removes.find((r) => r.product === pr);
            return (
              <li key={pr} className="flex items-center gap-3 px-3 py-2 text-sm">
                <input
                  type="checkbox"
                  aria-label={`${X.PRODUCT_LABEL[pr]} for ${u.firstName}`}
                  checked={Boolean(line)}
                  disabled={!l || pr === "transact"}
                  onChange={(e) =>
                    say(
                      A.setProduct(userId, pr, e.target.checked),
                      `${X.PRODUCT_LABEL[pr]} ${e.target.checked ? "added for" : "removed from"} ${u.firstName}`,
                    )
                  }
                />
                <span className="min-w-0 flex-1">
                  <span className="font-medium">{X.PRODUCT_LABEL[pr]}</span>
                  <span className="block text-[11px] text-muted-foreground">
                    {!l
                      ? "Not licensed for Summit"
                      : line
                        ? line.from === "role"
                          ? `From the role ${role?.name}`
                          : `Added for ${u.firstName} · ${srcText(line.src)}`
                        : removed
                          ? `Taken away for ${u.firstName} · ${srcText(removed.src)}`
                          : "Not included"}
                  </span>
                </span>
                {l && (
                  <span className="text-[11px] tabular-nums text-muted-foreground">
                    {l.seats === null
                      ? "No seat limit"
                      : `${X.seatUse(data, pr)} / ${l.seats} seats`}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <section>
        <h3 className="mb-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Offices
        </h3>
        <ul className="space-y-1.5">
          {u.officeIds.map((o, i) => {
            const src = ua?.officeSrc[o];
            return (
              <li
                key={o}
                className="flex flex-wrap items-center gap-2 rounded-xl border border-border px-3 py-2 text-sm"
              >
                <span className="font-medium">{X.officeName(data, o)}</span>
                <Chip tone={i === 0 ? "brand" : "muted"}>{i === 0 ? "Primary" : "Secondary"}</Chip>
                <SrcChip src={src} />
                <span className="ml-auto flex gap-1">
                  {src?.by === "person" && (
                    <Btn
                      size="sm"
                      variant="ghost"
                      title={
                        src.locked
                          ? "Let the roster feed change this again"
                          : "Keep this even if the roster feed disagrees"
                      }
                      onClick={() =>
                        say(
                          A.lockOffice(userId, o, !src.locked),
                          src.locked ? "Unlocked" : "Locked against the feed",
                        )
                      }
                    >
                      {src.locked ? (
                        <LockOpen className="size-3.5" />
                      ) : (
                        <Lock className="size-3.5" />
                      )}
                      {src.locked ? "Unlock" : "Lock"}
                    </Btn>
                  )}
                  <Btn size="sm" variant="ghost" onClick={() => setMoving({ from: o, to: "" })}>
                    {u.officeIds.length > 1 ? "Move or remove" : "Move"}
                  </Btn>
                </span>
              </li>
            );
          })}
        </ul>
        {moving && (
          <MoveBox userId={userId} from={moving.from} onDone={() => setMoving(undefined)} />
        )}
        <div className="mt-2 flex items-center gap-2">
          <Select
            label="Add a secondary office"
            value={addOffice}
            onChange={setAddOffice}
            options={[
              { value: "", label: "Add a secondary office…" },
              ...myOffices
                .filter(
                  (o) =>
                    !u.officeIds.includes(o) && !data.offices.find((x) => x.id === o)?.inactive,
                )
                .map((o) => ({ value: o, label: X.officeName(data, o) })),
            ]}
          />
          <Btn
            size="sm"
            variant="outline"
            disabled={!addOffice}
            onClick={() => (
              say(
                A.addSecondaryOffice(userId, addOffice),
                `${u.firstName} added to ${X.officeName(data, addOffice)}`,
              ),
              setAddOffice("")
            )}
          >
            <Plus className="size-3.5" /> Add
          </Btn>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          A secondary office widens what an office-scoped role sees. It doesn't move any files.
        </p>
      </section>

      <section>
        <h3 className="mb-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          People they work for
        </h3>
        {support.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Nobody: they see only what their role allows.
          </p>
        ) : (
          <ul className="text-sm">
            {support.map((s) => (
              <li key={s.personId + s.via}>
                {data.people.find((x) => x.id === s.personId)?.name}{" "}
                <span className="text-xs text-muted-foreground">
                  · {s.via === "team" ? `leads ${s.label}` : "assistant"}
                </span>
              </li>
            ))}
          </ul>
        )}
        {(helpers.length > 0 || teams.length > 0) && (
          <p className="mt-1 text-xs text-muted-foreground">
            {helpers.length > 0 &&
              `Assistants on their files: ${helpers.map((h) => nameOf(data, h.assistantId)).join(", ")}. `}
            {teams.length > 0 && `Teams: ${teams.map((t) => t.name).join(", ")}.`}
          </p>
        )}
      </section>

      {p && <WhyPicker personId={p.id} />}
    </div>
  );
}

function MoveBox({ userId, from, onDone }: { userId: string; from: string; onDone: () => void }) {
  const data = useData();
  const actor = useActor();
  const u = X.userById(data, userId)!;
  const [to, setTo] = useState("");
  const [primary, setPrimary] = useState(from === u.officeIds[0]);
  const targets = manageableOffices(data, actor).filter(
    (o) => o !== from && !data.offices.find((x) => x.id === o)?.inactive,
  );
  const pv = X.previewMove(data, X.SUMMIT, userId, from, to || null, primary);
  return (
    <div className="mt-2 rounded-xl border border-primary/30 bg-accent/40 p-3 text-sm">
      <p className="font-semibold">Leaving {X.officeName(data, from)}</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Select
          label="Going to"
          value={to}
          onChange={setTo}
          options={[
            ...(u.officeIds.length > 1
              ? [{ value: "", label: "Just remove this office" }]
              : [{ value: "", label: "Pick an office…" }]),
            ...targets
              .filter((o) => !u.officeIds.includes(o))
              .map((o) => ({ value: o, label: X.officeName(data, o) })),
          ]}
        />
        {to && (
          <label className="flex items-center gap-1.5 text-xs">
            <input
              type="checkbox"
              checked={primary}
              onChange={(e) => setPrimary(e.target.checked)}
            />{" "}
            Make it their primary office
          </label>
        )}
      </div>
      <p className="mt-2 text-xs text-muted-foreground">{pv.rule}</p>
      {pv.files.length > 0 && (
        <ul className="mt-1 space-y-0.5 text-xs">
          {pv.files.map((f) => (
            <li key={f.txId}>
              <span className="font-medium">{f.address}</span>: {f.outcome}
            </li>
          ))}
        </ul>
      )}
      <div className="mt-2 flex gap-2">
        <Btn
          size="sm"
          disabled={!to && u.officeIds.length === 1}
          onClick={() => {
            const r = A.moveOffice(userId, from, to || null, primary);
            if (!r.ok) return void toast.error(r.error);
            toast.success(r.files ? `${u.firstName}: ${r.files}` : `${u.firstName} updated`);
            onDone();
          }}
        >
          Confirm
        </Btn>
        <Btn size="sm" variant="ghost" onClick={onDone}>
          Cancel
        </Btn>
      </div>
    </div>
  );
}

/** "Why can they see this?" for one person and any file (why-access). */
function WhyPicker({ personId }: { personId: string }) {
  const data = useData();
  const p = data.people.find((x) => x.id === personId)!;
  const txs = data.transactions.filter((t) => t.status !== "released");
  const [txId, setTxId] = useState(txs.find((t) => t.agentId === personId)?.id ?? txs[0]!.id);
  const t = data.transactions.find((x) => x.id === txId)!;
  const ans = X.txAccess(data, p, t);
  return (
    <section>
      <h3 className="mb-1 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        Why can they see a file? <TraceTag id="why-access" />
      </h3>
      <Select
        label="File"
        value={txId}
        onChange={setTxId}
        options={txs.slice(0, 40).map((x) => ({
          value: x.id,
          label: `${x.address} (${data.people.find((q) => q.id === x.agentId)?.name ?? ""})`,
        }))}
      />
      <div
        className={cn(
          "mt-2 rounded-xl border px-3 py-2 text-sm",
          ans.can ? "border-ok/40 bg-ok-soft" : "border-border bg-secondary/40",
        )}
      >
        <p className="font-semibold">
          {ans.can ? `${p.name} can see it` : `${p.name} can't see it`}
        </p>
        <ul className="mt-1 space-y-0.5 text-xs text-muted-foreground">
          {ans.reasons.map((r) => (
            <li key={r.code + r.text}>· {r.text}</li>
          ))}
        </ul>
      </div>
    </section>
  );
}

// ---------- roles ----------
export function RolesTab() {
  const data = useData();
  const actor = useActor();
  const roles = X.rolesFor(data);
  const mayEdit = can(actor, "roles.manage");
  const [draft, setDraft] = useState<
    { id?: string; name: string; base: RoleId; scope: Scope; defaults: ProductId[] } | undefined
  >();
  const impact = draft?.id ? A.roleEditImpact(draft.id, draft.defaults) : [];
  const save = () => {
    if (!draft) return;
    const r = draft.id
      ? A.updateRole(draft.id, {
          name: draft.name,
          scope: draft.scope,
          defaults: draft.defaults,
          base: draft.base,
        })
      : A.createRole(draft);
    if (!r.ok) return void toast.error(r.error);
    toast.success(draft.id ? "Role saved" : `Role ${draft.name} created`);
    setDraft(undefined);
  };
  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_380px]">
      <Card
        pad={false}
        title={
          <span className="flex items-center gap-2">
            Roles <TraceTag id="role-scope" />
          </span>
        }
        action={
          mayEdit && (
            <Btn
              size="sm"
              onClick={() =>
                setDraft({ name: "", base: "agent", scope: "own", defaults: ["transact"] })
              }
            >
              <Plus className="size-3.5" /> New role
            </Btn>
          )
        }
      >
        <ul className="divide-y divide-border">
          {roles.map((r) => {
            const n = X.peopleOnRole(data, r.id).length;
            return (
              <li
                key={r.id}
                className="flex flex-wrap items-center gap-3 px-5 py-3 text-sm"
                data-role={r.id}
              >
                <div className="min-w-[220px] flex-1">
                  <p className="font-medium">
                    {r.name} {r.locked && <Chip tone="muted">Template</Chip>}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Works as {ROLE_LABEL[r.base]} · {X.SCOPE_LABEL[r.scope]} ·{" "}
                    {r.defaults.map((p) => X.PRODUCT_LABEL[p]).join(", ") || "No products"}
                  </p>
                </div>
                <span className="text-xs text-muted-foreground">
                  {n} {n === 1 ? "person" : "people"}
                </span>
                {mayEdit && (
                  <span className="flex gap-1">
                    {r.locked ? (
                      <Btn
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          setDraft({
                            name: `${r.name} (copy)`,
                            base: r.base,
                            scope: r.scope,
                            defaults: [...r.defaults],
                          })
                        }
                      >
                        Copy
                      </Btn>
                    ) : (
                      <>
                        <Btn
                          size="sm"
                          variant="ghost"
                          onClick={() =>
                            setDraft({
                              id: r.id,
                              name: r.name,
                              base: r.base,
                              scope: r.scope,
                              defaults: [...r.defaults],
                            })
                          }
                        >
                          Edit
                        </Btn>
                        <Btn
                          size="sm"
                          variant="ghost"
                          onClick={() => say(A.deleteRole(r.id), `${r.name} deleted`)}
                        >
                          <Trash2 className="size-3.5" />
                        </Btn>
                      </>
                    )}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      </Card>
      <div className="space-y-4">
        {draft ? (
          <Card title={draft.id ? "Edit role" : "New role"}>
            <div className="space-y-2.5 text-sm">
              <input
                aria-label="Role name"
                placeholder="Role name"
                className={inputCls}
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              />
              <div className="flex flex-wrap gap-2">
                <Select
                  label="Works as"
                  value={draft.base}
                  onChange={(v) => setDraft({ ...draft, base: v })}
                  options={(
                    ["agent", "tc", "reviewer", "office_manager", "broker"] as RoleId[]
                  ).map((r) => ({ value: r, label: `Works as ${ROLE_LABEL[r]}` }))}
                />
                <Select
                  label="Sees"
                  value={draft.scope}
                  onChange={(v) => setDraft({ ...draft, scope: v })}
                  options={SCOPES.map((s) => ({ value: s, label: X.SCOPE_LABEL[s] }))}
                />
              </div>
              <p className="text-xs font-semibold text-muted-foreground">Starts with</p>
              {PRODUCTS.filter((p) => X.licence(data, p)).map((p) => (
                <label key={p} className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={draft.defaults.includes(p)}
                    disabled={p === "transact"}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        defaults: e.target.checked
                          ? [...draft.defaults, p]
                          : draft.defaults.filter((x) => x !== p),
                      })
                    }
                  />
                  {X.PRODUCT_LABEL[p]}
                </label>
              ))}
              {impact.length > 0 && (
                <div className="rounded-lg bg-warn-soft px-3 py-2 text-xs">
                  {impact.map((i) => (
                    <p key={i.product}>
                      {i.adds} {i.adds === 1 ? "person gets" : "people get"}{" "}
                      {X.PRODUCT_LABEL[i.product]}
                      {i.seats !== null &&
                        ` · ${i.after} of ${i.seats} seats${i.after > i.seats ? " (not enough)" : ""}`}
                    </p>
                  ))}
                </div>
              )}
              <div className="flex gap-2">
                <Btn size="sm" onClick={save}>
                  Save
                </Btn>
                <Btn size="sm" variant="ghost" onClick={() => setDraft(undefined)}>
                  Cancel
                </Btn>
              </div>
            </div>
          </Card>
        ) : (
          <Card title="How roles work here">
            <p className="text-sm text-muted-foreground">
              A role says what someone does and how much of the brokerage they see. Products are
              given per person on top of the role, so two agents with different tools are still both
              just "Agent". Templates can't be edited; copy one to make your own.
            </p>
          </Card>
        )}
      </div>
    </div>
  );
}

// ---------- products and seats ----------
export function ProductsTab({ onOpen }: { onOpen: (userId: string) => void }) {
  const data = useData();
  const [pr, setPr] = useState<ProductId>("cloudcma");
  const people = data.lwa!.users.filter(
    (u) => u.status === "active" && X.hasProduct(data, u.id, pr),
  );
  return (
    <div className="grid gap-4 xl:grid-cols-[340px_1fr]">
      <Card
        title={
          <span className="flex items-center gap-2">
            Seats <TraceTag id="person-products" />
          </span>
        }
      >
        <ul className="space-y-1">
          {PRODUCTS.map((p) => {
            const l = X.licence(data, p);
            const used = X.seatUse(data, p);
            return (
              <li key={p}>
                <button
                  type="button"
                  onClick={() => setPr(p)}
                  className={cn(
                    "flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm",
                    pr === p ? "bg-accent" : "hover:bg-secondary",
                  )}
                >
                  <span className="flex-1 font-medium">{X.PRODUCT_LABEL[p]}</span>
                  <span className="text-xs tabular-nums text-muted-foreground">
                    {!l
                      ? "Not licensed"
                      : l.seats === null
                        ? `${used} · included`
                        : `${used} / ${l.seats}`}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        <p className="mt-2 text-xs text-muted-foreground">
          Broker OS includes Transact for everyone (D18).
        </p>
      </Card>
      <Card pad={false} title={`${X.PRODUCT_LABEL[pr]}: ${people.length} people`}>
        <ul className="divide-y divide-border">
          {people.map((u) => {
            const line = X.productsOf(data, u.id).find((x) => x.product === pr)!;
            return (
              <li key={u.id} className="flex items-center gap-3 px-5 py-2.5 text-sm">
                <span className="flex-1 font-medium">
                  {u.firstName} {u.lastName}
                </span>
                <span className="text-xs text-muted-foreground">
                  {line.from === "role"
                    ? `from ${X.roleOfUser(data, u.id)?.name}`
                    : `added · ${srcText(line.src)}`}
                </span>
                <Btn size="sm" variant="ghost" onClick={() => onOpen(u.id)}>
                  Access
                </Btn>
              </li>
            );
          })}
        </ul>
      </Card>
    </div>
  );
}

// ---------- offices ----------
export function OfficesTab() {
  const data = useData();
  const actor = useActor();
  const mayEdit = can(actor, "offices.manage");
  const [form, setForm] = useState({ name: "", city: "", code: "" });
  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_340px]">
      <Card
        pad={false}
        title={
          <span className="flex items-center gap-2">
            Offices <TraceTag id="office-management" />
          </span>
        }
      >
        <ul className="divide-y divide-border">
          {data.offices.map((o) => {
            const people = data.lwa!.users.filter(
              (u) => u.status === "active" && u.officeIds.includes(o.id),
            );
            const primary = people.filter((u) => u.officeIds[0] === o.id).length;
            const files = data.transactions.filter(
              (t) => t.officeId === o.id && t.status === "active",
            ).length;
            const archiveList = (data.access?.archives ?? []).filter((x) => x.forOfficeId === o.id);
            const archives = archiveList.length;
            return (
              <li
                key={o.id}
                className={cn(
                  "flex flex-wrap items-center gap-3 px-5 py-3 text-sm",
                  o.inactive && "opacity-60",
                )}
              >
                <div className="min-w-[200px] flex-1">
                  <p className="font-medium">
                    {o.name} <span className="text-xs text-muted-foreground">{o.code}</span>{" "}
                    {o.inactive && <Chip tone="muted">Closed</Chip>}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {o.city}
                    {o.address ? ` · ${o.address}` : ""}
                  </p>
                </div>
                <span className="text-xs text-muted-foreground">
                  {primary} primary · {people.length - primary} secondary · {files} live files
                  {archives ? ` · ${archives} archive copies` : ""}
                </span>
                {mayEdit && !o.inactive && (
                  <Btn
                    size="sm"
                    variant="ghost"
                    onClick={() => say(A.closeOffice(o.id), `${o.name} closed`)}
                  >
                    Close
                  </Btn>
                )}
                {archives > 0 && (
                  <details className="w-full text-xs text-muted-foreground">
                    <summary className="cursor-pointer">
                      Archive copies the office keeps (read only)
                    </summary>
                    <ul className="mt-1 space-y-0.5">
                      {archiveList.map((x) => (
                        <li key={x.id}>
                          {x.snapshot.address} · {x.snapshot.ref} · {x.snapshot.docs.length}{" "}
                          documents · {x.reason} · {x.at.slice(0, 10)}
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </li>
            );
          })}
        </ul>
      </Card>
      {mayEdit && (
        <Card title="Add an office">
          <div className="space-y-2">
            <input
              aria-label="Office name"
              placeholder="Name"
              className={inputCls}
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                aria-label="City"
                placeholder="City"
                className={inputCls}
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
              />
              <input
                aria-label="Code"
                placeholder="Code"
                className={inputCls}
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value })}
              />
            </div>
            <Btn
              size="sm"
              onClick={() => {
                const r = A.createOffice(form);
                if (!r.ok) return void toast.error(r.error);
                toast.success(`${form.name} added`);
                setForm({ name: "", city: "", code: "" });
              }}
            >
              Add office
            </Btn>
            <p className="text-xs text-muted-foreground">
              Closing an office needs it empty: move its people and live files first.
            </p>
          </div>
        </Card>
      )}
    </div>
  );
}

// ---------- teams and assistants ----------
export function TeamsTab() {
  const data = useData();
  const actor = useActor();
  const a = data.access!;
  const active = data.lwa!.users.filter((u) => u.status === "active");
  const [name, setName] = useState("");
  const [lead, setLead] = useState("");
  const [agent, setAgent] = useState("");
  const [assistant, setAssistant] = useState("");
  const opts = [
    { value: "", label: "Pick a person…" },
    ...active.map((u) => ({ value: u.id, label: `${u.firstName} ${u.lastName}` })),
  ];
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <Card
        title={
          <span className="flex items-center gap-2">
            <UsersIcon className="size-4" /> Teams <TraceTag id="team-delegation" />
          </span>
        }
      >
        <p className="mb-3 text-xs text-muted-foreground">
          A team is a group of people, not an office. The lead sees the members' files; members
          don't see each other's. Only a managing broker, or an office manager for their offices,
          changes a team.
        </p>
        {a.teams.length === 0 && <EmptyState title="No teams yet" />}
        <ul className="space-y-3">
          {a.teams.map((t) => (
            <TeamBox key={t.id} teamId={t.id} />
          ))}
        </ul>
        {can(actor, "teams.manage") && (
          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border pt-3">
            <input
              aria-label="Team name"
              placeholder="New team name"
              className={`${inputCls} w-44`}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <Select label="Lead" value={lead} onChange={setLead} options={opts} />
            <Btn
              size="sm"
              onClick={() => {
                const r = A.createTeam(name, lead || undefined, []);
                if (!r.ok) return void toast.error(r.error);
                toast.success(`${name} created`);
                setName("");
              }}
            >
              Create
            </Btn>
          </div>
        )}
      </Card>
      <Card title="Assistants">
        <p className="mb-3 text-xs text-muted-foreground">
          An assistant works on one agent's files. The agent names them (or a managing broker does);
          either of them can end it.
        </p>
        <ul className="divide-y divide-border">
          {a.delegations.map((d) => (
            <li key={d.id} className="flex items-center gap-2 py-2 text-sm">
              <span className="flex-1">
                <b>{nameOf(data, d.assistantId)}</b> works on <b>{nameOf(data, d.agentId)}</b>'s
                files
              </span>
              <span className="text-[11px] text-muted-foreground">since {d.at.slice(0, 10)}</span>
              {actor.role === "broker" && (
                <Btn
                  size="sm"
                  variant="ghost"
                  onClick={() => say(A.removeAssistant(d.id), "Ended")}
                >
                  <XIcon className="size-3.5" />
                </Btn>
              )}
            </li>
          ))}
        </ul>
        {actor.role !== "broker" ? (
          <p className="mt-3 border-t border-border pt-3 text-xs text-muted-foreground">
            Agents name their own assistants from their account page; a managing broker can do it
            here.
          </p>
        ) : (
          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border pt-3">
            <Select label="Agent" value={agent} onChange={setAgent} options={opts} />
            <Select label="Assistant" value={assistant} onChange={setAssistant} options={opts} />
            <Btn
              size="sm"
              disabled={!agent || !assistant}
              onClick={() => say(A.addAssistant(agent, assistant), "Assistant added")}
            >
              Add
            </Btn>
          </div>
        )}
      </Card>
    </div>
  );
}
function TeamBox({ teamId }: { teamId: string }) {
  const data = useData();
  const t = data.access!.teams.find((x) => x.id === teamId)!;
  const [add, setAdd] = useState("");
  const leadInactive = t.leadId && X.userById(data, t.leadId)?.status !== "active";
  const others = data.lwa!.users.filter(
    (u) => u.status === "active" && !t.memberIds.includes(u.id),
  );
  return (
    <li className="rounded-xl border border-border p-3 text-sm" data-team={t.id}>
      <div className="flex items-center gap-2">
        <p className="flex-1 font-semibold">{t.name}</p>
        <Btn size="sm" variant="ghost" onClick={() => say(A.deleteTeam(t.id), `${t.name} removed`)}>
          <Trash2 className="size-3.5" />
        </Btn>
      </div>
      <p className="text-xs text-muted-foreground">
        Lead: {t.leadId ? nameOf(data, t.leadId) : "none"}
        {leadInactive ? " (deactivated: pick a new lead)" : ""}
      </p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {t.memberIds
          .filter((m) => m !== t.leadId)
          .map((m) => (
            <span
              key={m}
              className="inline-flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-xs"
            >
              {nameOf(data, m)}
              <button
                type="button"
                aria-label={`Remove ${nameOf(data, m)}`}
                onClick={() =>
                  say(
                    A.setTeamMembers(
                      t.id,
                      t.memberIds.filter((x) => x !== m),
                      t.leadId,
                    ),
                    "Removed",
                  )
                }
              >
                <XIcon className="size-3" />
              </button>
            </span>
          ))}
      </div>
      <div className="mt-2 flex items-center gap-2">
        <Select
          label={`Add to ${t.name}`}
          value={add}
          onChange={setAdd}
          options={[
            { value: "", label: "Add a member…" },
            ...others.map((u) => ({ value: u.id, label: `${u.firstName} ${u.lastName}` })),
          ]}
        />
        <Btn
          size="sm"
          variant="outline"
          disabled={!add}
          onClick={() => (
            say(A.setTeamMembers(t.id, [...t.memberIds, add], t.leadId), "Added"),
            setAdd("")
          )}
        >
          Add
        </Btn>
      </div>
    </li>
  );
}

// ---------- roster feed ----------
const OUTCOME: Record<
  string,
  { label: string; tone: "ok" | "warn" | "info" | "muted" | "urgent" }
> = {
  apply: { label: "Will apply", tone: "info" },
  "keep-locked": { label: "Kept: locked by a person", tone: "ok" },
  "replace-person-change": { label: "Replaces a person's change", tone: "warn" },
  end: { label: "Ends membership", tone: "urgent" },
  applied: { label: "Applied", tone: "info" },
  "kept-locked": { label: "Kept: locked", tone: "ok" },
  "replaced-person-change": { label: "Replaced a person's change", tone: "warn" },
  "ended-by-feed": { label: "Ended by the feed", tone: "urgent" },
  "kept-last-broker": { label: "Kept: the only managing broker", tone: "warn" },
};
export function FeedTab() {
  const data = useData();
  const actor = useActor();
  const a = data.access!;
  const plan = X.planFeedSync(data);
  return (
    <div className="space-y-4">
      <Card
        title={
          <span className="flex items-center gap-2">
            Tonight's roster file <TraceTag id="access-source" />
          </span>
        }
        action={
          plan.length > 0 &&
          actor.role === "broker" && (
            <Btn
              size="sm"
              onClick={() => {
                const r = A.runFeedSync();
                if (!r.ok) return void toast.error(r.error);
                toast.success(
                  `Feed applied: ${r.applied} changed, ${r.kept} kept, ${r.replaced} replaced, ${r.ended} ended`,
                );
              }}
            >
              <RefreshCw className="size-3.5" /> Run it now
            </Btn>
          )
        }
      >
        <p className="mb-3 text-xs text-muted-foreground">
          For Summit (Broker Pro) the feed only brings offices and who is still a member: it never
          touches roles or products. For member-benefit brokerages (Lite, Edition) the feed is the
          user management. A change a person locks is kept; anything the feed replaces is logged,
          with a way to put it back.
        </p>
        {plan.length === 0 ? (
          <EmptyState title="Nothing pending" body="Reset the demo to get a new roster file." />
        ) : (
          <ul className="divide-y divide-border">
            {plan.map((l) => (
              <li
                key={l.clientId + l.userId + l.field}
                className="flex flex-wrap items-center gap-3 py-2 text-sm"
              >
                <span className="min-w-[180px] flex-1">
                  <b>{l.name}</b>{" "}
                  <span className="text-xs text-muted-foreground">
                    · {X.clientById(data, l.clientId)?.name}
                  </span>
                </span>
                <span className="text-xs">
                  {l.field}: {l.before} → <b>{l.after}</b>
                </span>
                <Chip tone={OUTCOME[l.outcome]!.tone}>{OUTCOME[l.outcome]!.label}</Chip>
                {l.personChange && <SrcChip src={l.personChange} />}
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card title="Feed log">
        {a.syncLog.length === 0 ? (
          <EmptyState title="No runs yet" />
        ) : (
          <ul className="divide-y divide-border">
            {a.syncLog.map((l, i) => (
              <li key={i} className="flex flex-wrap items-center gap-3 py-2 text-sm">
                <span className="min-w-[180px] flex-1">
                  <b>
                    {l.clientId === X.SUMMIT
                      ? nameOf(data, l.userId)
                      : a.memberUsers.find((m) => m.id === l.userId)?.firstName}
                  </b>{" "}
                  <span className="text-xs text-muted-foreground">
                    · {X.clientById(data, l.clientId)?.name}
                  </span>
                </span>
                <span className="text-xs">
                  {l.field}: {l.before} → <b>{l.after}</b>
                </span>
                <Chip tone={OUTCOME[l.outcome]?.tone ?? "muted"}>
                  {OUTCOME[l.outcome]?.label ?? l.outcome}
                </Chip>
                {l.fileOutcome && (
                  <span className="w-full text-xs text-muted-foreground">
                    Files: {l.fileOutcome}
                  </span>
                )}
                {l.outcome === "replaced-person-change" &&
                  l.clientId === X.SUMMIT &&
                  !a.syncLog
                    .slice(i + 1)
                    .some((x) => x.userId === l.userId && x.after === l.before) && (
                    <Btn
                      size="sm"
                      variant="outline"
                      onClick={() => say(A.restoreAndLock(i), "Restored and locked")}
                    >
                      <Lock className="size-3.5" /> Restore and lock
                    </Btn>
                  )}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

// ---------- who can see this file (on the transaction) ----------
export function WhoCanSeeCard({ tx }: { tx: Transaction }) {
  const data = useData();
  const [open, setOpen] = useState(false);
  const rows = useMemo(() => X.whoCanSee(data, tx).filter((r) => r.answer.can), [data, tx]);
  if (!data.access) return null;
  return (
    <Card
      title={
        <span className="flex items-center gap-2">
          <Eye className="size-4" /> Who can see this file <TraceTag id="why-access" />
        </span>
      }
      action={
        <Btn size="sm" variant="ghost" onClick={() => setOpen(!open)}>
          {open ? "Hide" : `${rows.length} people`}
        </Btn>
      }
    >
      {open ? (
        <ul className="space-y-1.5 text-sm">
          {rows.map(({ person, answer }) => (
            <li key={person.id}>
              <span className="font-medium">{person.name}</span>{" "}
              <span className="text-xs text-muted-foreground">· {person.title}</span>
              <span className="block text-xs text-muted-foreground">
                {answer.reasons
                  .filter((r) => r.code !== "left-office")
                  .map((r) => r.text)
                  .join(" ")}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">
          {rows
            .slice(0, 4)
            .map((r) => r.person.name)
            .join(", ")}
          {rows.length > 4 ? ` and ${rows.length - 4} more` : ""}.
        </p>
      )}
      <p className="mt-2 text-xs text-muted-foreground">
        Change who sees it from{" "}
        <Link to="/users" search={{ tab: "people" }} className="underline">
          Users
        </Link>
        .
      </p>
    </Card>
  );
}

export const accessRowSummary = (data: AppData, u: PlatformUser) => {
  const role = X.roleOfUser(data, u.id);
  const prods = X.productsOf(data, u.id).map((p) => X.PRODUCT_LABEL[p.product]);
  return {
    role: role?.name ?? ROLE_LABEL[u.roleId],
    scope: role ? X.SCOPE_LABEL[role.scope] : "",
    products: prods,
  };
};

/** Critic X11: the archive copies a person was given when a file stayed with an office (read only). */
export function MyArchiveCopies() {
  const data = useData();
  const actor = useActor();
  const mine = (data.access?.archives ?? []).filter((x) => x.forPersonId === actor.id);
  if (!mine.length) return null;
  return (
    <Card className="mb-4" title={`Archive copies (${mine.length})`}>
      <p className="mb-2 text-xs text-muted-foreground">
        Files you worked that stayed with an office when you moved. Read only: a copy of the file as
        it was, with its documents.
      </p>
      <ul className="divide-y divide-border text-sm">
        {mine.map((x) => (
          <li key={x.id} className="flex flex-wrap items-center gap-3 py-2">
            <Link
              to="/transactions/$txId"
              params={{ txId: x.txId }}
              search={{}}
              className="font-medium hover:underline"
            >
              {x.snapshot.address}
            </Link>
            <span className="text-xs text-muted-foreground">
              {x.snapshot.ref} · {x.snapshot.docs.length} documents · {x.reason} ·{" "}
              {x.at.slice(0, 10)}
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** Critic X12: an agent names or ends their own assistants, without the admin pages. */
export function MyAssistantsCard() {
  const data = useData();
  const actor = useActor();
  const me = data.access ? X.summitUser(data, actor.id) : undefined;
  const [pick, setPick] = useState("");
  if (!me || !data.access) return null;
  const mine = data.access.delegations.filter((d) => d.agentId === me.id);
  const helping = data.access.delegations.filter((d) => d.assistantId === me.id);
  const others = data.lwa!.users.filter(
    (u) => u.status === "active" && u.id !== me.id && !mine.some((d) => d.assistantId === u.id),
  );
  return (
    <Card
      className="mb-4"
      title={
        <span className="flex items-center gap-2">
          Who can work on your files <TraceTag id="team-delegation" />
        </span>
      }
    >
      <p className="mb-2 text-xs text-muted-foreground">
        An assistant sees and works on your Summit files, not anyone else's. You can end it any
        time.
      </p>
      <ul className="divide-y divide-border text-sm">
        {mine.map((d) => (
          <li key={d.id} className="flex items-center gap-2 py-2">
            <span className="flex-1 font-medium">{nameOf(data, d.assistantId)}</span>
            <Btn size="sm" variant="ghost" onClick={() => say(A.removeAssistant(d.id), "Ended")}>
              End
            </Btn>
          </li>
        ))}
        {helping.map((d) => (
          <li key={d.id} className="flex items-center gap-2 py-2">
            <span className="flex-1">
              You work on <b>{nameOf(data, d.agentId)}</b>'s files
            </span>
            <Btn
              size="sm"
              variant="ghost"
              onClick={() => say(A.removeAssistant(d.id), "You stepped down")}
            >
              Step down
            </Btn>
          </li>
        ))}
      </ul>
      <div className="mt-2 flex items-center gap-2">
        <Select
          label="Add an assistant"
          value={pick}
          onChange={setPick}
          options={[
            { value: "", label: "Add an assistant…" },
            ...others.map((u) => ({ value: u.id, label: `${u.firstName} ${u.lastName}` })),
          ]}
        />
        <Btn
          size="sm"
          variant="outline"
          disabled={!pick}
          onClick={() => (say(A.addAssistant(me.id, pick), "Assistant added"), setPick(""))}
        >
          Add
        </Btn>
      </div>
    </Card>
  );
}
