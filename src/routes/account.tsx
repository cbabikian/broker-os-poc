/**
 * Phase 5 (recovery-contact, client-view-all): the person's own Lone Wolf Account. Sign-in email, a way back in,
 * ways to sign in, and every client the account belongs to (including ones it no longer does).
 */
import { MyAssistantsCard } from "@/components/access/AccessAdmin";
import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { KeyRound, LifeBuoy, Mail, ShieldAlert, UserCircle } from "lucide-react";
import { toast } from "sonner";
import { FoundationShell } from "@/components/foundation/FoundationShell";
import { Btn, Card, Chip, PageHeader } from "@/components/kit";
import { lwaRemoveIdpLink, lwaRequestCode, lwaRequestEmailChange, lwaSetPassword, lwaStepUp, lwaVerifyCode, sessionScoped, setClient } from "@/domain/actions";
import { CLIENT_NAME, clientsFor, isManagedEmail, lwaNow, maskEmail, maskPhone, userOfAccount } from "@/domain/lwa";
import { ROLE_LABEL } from "@/domain/permissions";
import { useActor, useData, useSession } from "@/domain/store";
import { BackupStep } from "@/features/lwa/Backup";
import { TraceTag } from "@/trace/TraceUI";

export const Route = createFileRoute("/account")({
  head: () => ({ meta: [{ title: "Your account | Lone Wolf" }] }),
  component: AccountPage,
});
const inputCls = "h-9 w-full rounded-lg border border-border bg-surface px-3 text-sm outline-none focus:ring-2 focus:ring-ring/30";

function AccountPage() {
  const data = useData();
  const actor = useActor();
  const { client } = useSession();
  const lwa = data.lwa!;
  const acc = lwa.accounts.find((a) => a.id === lwa.session?.lwaId) ?? lwa.accounts.find((a) => a.personId === actor.id);
  const now = lwaNow(data);
  const [editBackup, setEditBackup] = useState(false);
  const [pw, setPw] = useState("");
  const [stepPw, setStepPw] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [emailCode, setEmailCode] = useState<{ id: string; value: string } | null>(null);
  if (!acc)
    return (
      <FoundationShell>
        <PageHeader title="Your account" subtitle="Nobody is signed in." actions={<Link to="/lwa" search={{ flow: "signin" }} className="text-sm font-medium text-primary hover:underline">Sign in</Link>} />
      </FoundationShell>
    );
  const scoped = sessionScoped(lwa) && lwa.session?.lwaId === acc.id;
  const member = userOfAccount(lwa, acc.id);
  const person = data.people.find((p) => p.id === acc.personId);
  const clients = person ? clientsFor(data, person) : undefined;
  const idpName = (id: string) => lwa.idps.find((i) => i.id === id)?.name ?? id;
  const via = lwa.idps.find((i) => i.id === lwa.session?.idpId)?.name;
  return (
    <FoundationShell>
      <PageHeader eyebrow="Lone Wolf Account" icon={UserCircle} title={`${acc.firstName} ${acc.lastName}`} subtitle="This account is yours. Brokerages and associations connect to it; they don't own it." />
      <MyAssistantsCard />
      {scoped && (
        <Card className="mb-4 border border-warn/40">
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <ShieldAlert className="size-5 text-warn" />
            <p className="min-w-[240px] flex-1">
              You came in through <b>{via}</b>, so this session reaches {CLIENT_NAME} only. Confirm it's you to change anything here or to see your other clients and your own transactions.
            </p>
            {acc.hasPassword ? (
              <form
                className="flex items-center gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  const r = lwaStepUp({ kind: "password", password: stepPw });
                  if (r.ok) toast.success("Confirmed");
                  else toast.error(r.error);
                }}
              >
                <input aria-label="Lone Wolf password" type="password" placeholder="Lone Wolf password" className={`${inputCls} w-48`} value={stepPw} onChange={(e) => setStepPw(e.target.value)} />
                <Btn type="submit" size="sm">
                  Confirm it's me
                </Btn>
              </form>
            ) : (
              <span className="text-xs text-muted-foreground">
                {lwa.session?.duringCreation ? "This account was just created for you: you can add a backup contact and a password below now." : "This account has no password. Use a code to your backup contact, or Lone Wolf support (not built in this prototype)."}
              </span>
            )}
          </div>
        </Card>
      )}
      {acc.needsEmail && (
        <Card className="mb-4 border border-urgent/40">
          <p className="text-sm">
            <b>Add a sign-in email.</b> Your earlier work address was given to someone else at its organisation. Your account and everything in it is still yours.
          </p>
        </Card>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title={<span className="flex items-center gap-2"><Mail className="size-4 text-primary" /> Sign-in email</span>}>
          <p className="text-sm">
            <span className="font-medium">{acc.email ?? "None"}</span> {acc.email && <Chip tone="ok">Verified</Chip>} {isManagedEmail(lwa, acc.email) && <Chip tone="warn">Work address</Chip>}
          </p>
          {acc.pendingEmailChange ? (
            <p className="mt-2 text-sm text-muted-foreground">
              Changing to <b>{acc.pendingEmailChange.to}</b> on {acc.pendingEmailChange.effectiveAt.slice(0, 10)}. Your current address was told and can cancel it until then.
            </p>
          ) : emailCode ? (
            <form
              className="mt-3 flex items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                const v = lwaVerifyCode(emailCode.id, emailCode.value);
                if (!v.ok) return void toast.error(v.error);
                const r = lwaRequestEmailChange(newEmail, emailCode.id);
                if (!r.ok) return void toast.error(r.error);
                toast.success(r.effectiveAt <= now ? "Sign-in email changed" : `Your sign-in email changes on ${r.effectiveAt.slice(0, 10)}`);
                setEmailCode(null);
                setNewEmail("");
              }}
            >
              <input aria-label="Code sent to the new address" placeholder="Code sent to the new address" className={inputCls} value={emailCode.value} onChange={(e) => setEmailCode({ ...emailCode, value: e.target.value })} />
              <Btn type="submit" size="sm">
                Confirm
              </Btn>
            </form>
          ) : (
            <form
              className="mt-3 flex items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                const r = lwaRequestCode("verify-new-email", `${acc.id}|${newEmail.trim().toLowerCase()}`);
                if (!r.ok) return void toast.error(r.error);
                setEmailCode({ id: r.codeId, value: "" });
                toast.message(`Code sent to ${r.sentTo}`, { description: "Prototype: read it in the inbox at the bottom of this page." });
              }}
            >
              <input aria-label="New sign-in email" type="email" placeholder="Move to a different email" className={inputCls} value={newEmail} onChange={(e) => setNewEmail(e.target.value)} disabled={scoped} />
              <Btn type="submit" size="sm" variant="outline" disabled={scoped || !newEmail}>
                Change
              </Btn>
            </form>
          )}
          <p className="mt-2 text-xs text-muted-foreground">A change waits 7 days and the current address can cancel it, so nobody who gets into your session for a moment can take the account.</p>
        </Card>

        <Card title={<span className="flex items-center gap-2"><LifeBuoy className="size-4 text-primary" /> A way back in</span>} action={<TraceTag id="recovery-contact" />}>
          {acc.recovery && !editBackup ? (
            <>
              <p className="text-sm">
                <span className="font-medium">{acc.recovery.email ? maskEmail(acc.recovery.email) : maskPhone(acc.recovery.phone)}</span>{" "}
                {acc.recovery.usableFrom <= now ? <Chip tone="ok">Ready</Chip> : <Chip tone="warn">Usable from {acc.recovery.usableFrom.slice(0, 10)}</Chip>}
              </p>
              <p className="mt-2 text-xs text-muted-foreground">If you lose your sign-in email, a code sent here gets you back in.</p>
              <div className="mt-3">
                <Btn size="sm" variant="outline" disabled={scoped} onClick={() => setEditBackup(true)}>
                  Change
                </Btn>
              </div>
            </>
          ) : scoped && !lwa.session?.duringCreation ? (
            <p className="text-sm text-muted-foreground">Confirm it's you (above) to add a backup contact.</p>
          ) : (
            <div className="mx-auto max-w-sm">
              <BackupStep later={acc.recovery ? "Keep the current one" : "I'll do this later"} onDone={(added) => (setEditBackup(false), added && toast.success("Backup contact saved"))} />
              <p className="mt-2 text-center text-xs text-muted-foreground">Prototype: the code appears in the inbox at the bottom of this page.</p>
            </div>
          )}
        </Card>

        <Card title={<span className="flex items-center gap-2"><KeyRound className="size-4 text-primary" /> Ways to sign in</span>}>
          <ul className="space-y-2 text-sm">
            <li className="flex items-center gap-2">
              <span className="flex-1">Password</span>
              {acc.hasPassword ? <Chip tone="ok">Set</Chip> : <Chip tone="muted">None (account was created for you)</Chip>}
            </li>
            {!acc.hasPassword && (
              <li>
                <form
                  className="flex items-center gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const r = lwaSetPassword(pw);
                    if (r.ok) (toast.success("Password set"), setPw(""));
                    else toast.error(r.error);
                  }}
                >
                  <input aria-label="New password" type="password" placeholder="Add a password (8 or more)" className={inputCls} value={pw} onChange={(e) => setPw(e.target.value)} />
                  <Btn type="submit" size="sm" variant="outline">
                    Add
                  </Btn>
                </form>
              </li>
            )}
            {acc.idpLinks.map((l) => (
              <li key={l.idpId} className="flex items-center gap-2">
                <span className="flex-1">
                  {idpName(l.idpId)}
                  <span className="block text-xs text-muted-foreground">
                    Connected {l.at.slice(0, 10)} · {l.how === "auto-created" ? "account created from this sign-in" : l.how === "confirmed" ? "you confirmed it" : "connected automatically (verified legacy email)"}
                  </span>
                </span>
                <Btn
                  size="sm"
                  variant="ghost"
                  disabled={scoped}
                  onClick={() => {
                    const r = lwaRemoveIdpLink(l.idpId);
                    if (r.ok) toast.success("Removed");
                    else toast.error(r.error);
                  }}
                >
                  Remove
                </Btn>
              </li>
            ))}
            {acc.idpLinks.length === 0 && <li className="text-xs text-muted-foreground">No organisation sign-ins connected.</li>}
          </ul>
        </Card>

        <Card title="Your clients" action={<TraceTag id="client-view-all" />}>
          <ul className="space-y-2 text-sm">
            {member?.status === "active" && (
              <li className="flex items-center gap-2">
                <span className="flex-1">
                  {CLIENT_NAME}
                  <span className="block text-xs text-muted-foreground">{ROLE_LABEL[member.roleId]}</span>
                </span>
                <Chip tone="ok">Member</Chip>
              </li>
            )}
            <li className="flex items-center gap-2">
              <span className="flex-1">
                {acc.firstName} {acc.lastName}
                <span className="block text-xs text-muted-foreground">Personal: your own transactions{scoped ? " (confirm it's you to open)" : ""}</span>
              </span>
              <Chip tone="info">Yours</Chip>
            </li>
            {(acc.otherClients ?? []).map((c) => (
              <li key={c} className="flex items-center gap-2">
                <span className="flex-1">{c}</span>
                <Chip tone="ok">Member</Chip>
              </li>
            ))}
            {(clients?.former ?? acc.formerClients ?? []).map((f) => (
              <li key={f.name} className="flex items-center gap-2 text-muted-foreground">
                <span className="flex-1">
                  {f.name}
                  <span className="block text-xs">You no longer have access since {f.endedAt.slice(0, 10)}. Its transactions stayed with {f.name}.</span>
                </span>
                <Chip tone="muted">Ended</Chip>
              </li>
            ))}
          </ul>
          {person && (
            <p className="mt-3 text-xs text-muted-foreground">
              The app opens on <b>View all</b>, so nothing disappears when you belong to more than one.{" "}
              {client !== "all" && (
                <button type="button" className="font-medium text-primary hover:underline" onClick={() => setClient("all")}>
                  Switch to View all
                </button>
              )}
            </p>
          )}
        </Card>
      </div>
      <div className="mt-4 rounded-xl border border-dashed border-border p-4 text-sm">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Prototype inbox (latest messages; nothing is really sent)</p>
        <ul className="mt-2 space-y-1.5">
          {lwa.outbox.slice(0, 4).map((m) => (
            <li key={m.id} className="flex flex-wrap items-baseline gap-2 text-xs">
              <span className="text-muted-foreground">To {m.to}</span>
              <span className="font-medium">{m.kind === "code" ? "Your Lone Wolf code" : m.subject}</span>
              {m.code && <span className="rounded bg-secondary px-1.5 py-0.5 font-mono font-semibold tracking-widest">{m.code}</span>}
            </li>
          ))}
        </ul>
      </div>
    </FoundationShell>
  );
}
