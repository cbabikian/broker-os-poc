/**
 * Phase 5: the screens a person sees on the way in. Each flow asks a resolver in domain/lwa.ts what to show, so
 * no screen asks "do you already have an account?" (detect, don't ask). Standalone (no app shell): these happen
 * before the person is inside. Simulated: no real provider, mailbox or SMS is called.
 */
import { useEffect, useState, type ReactNode } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Check, Loader2 } from "lucide-react";
import {
  lwaAcceptInvitation,
  lwaCancelEmailChange,
  lwaConfirmSsoLink,
  lwaContinueSignup,
  lwaCreateAccount,
  lwaOpenInvite,
  lwaReleaseEmail,
  lwaRequestCode,
  lwaRequestNewInvitation,
  lwaRequestSignInCode,
  lwaSignInPassword,
  lwaSignInWithCode,
  lwaSignOut,
  lwaSso,
  lwaStartRecovery,
  lwaStartSignup,
  type CreateAccountInput,
} from "@/domain/actions";
import { CLIENT_NAME, maskEmail, resolveInvite, resolveSignup, resolveSso, userOfAccount, type SsoBranch } from "@/domain/lwa";
import { ROLE_LABEL } from "@/domain/permissions";
import { DEMO_PASSWORD, SSO_PRESETS } from "@/domain/seed.5";
import { useData } from "@/domain/store";
import type { SsoAssertion } from "@/domain/types";
import { BackupStep } from "./Backup";
import { INVITE_NEXT, SSO_NEXT } from "./next";
import { Accent, Err, Facts, Field, Foot, GreenBtn, H1, Locked, OtpStep, StageCard, Sub, TextLink, Why } from "./ui";

export interface LwaSearch {
  flow?: "invite" | "sso" | "signup" | "signin" | "recover" | "cancel";
  i?: string;
  t?: string;
  idp?: string;
  p?: string;
}
type Go = (s: LwaSearch) => void;

/** Where "take me in" goes: the app if the account is a member here, the account page if it only has its own client. */
function useEnter() {
  const navigate = useNavigate();
  const data = useData();
  return () => {
    const lwa = data.lwa!;
    const acc = lwa.accounts.find((a) => a.id === lwa.session?.lwaId);
    const member = userOfAccount(lwa, lwa.session?.lwaId);
    // An account whose address was reassigned goes to "add a sign-in email" first.
    void navigate({ to: member?.status === "active" && !acc?.needsEmail ? "/" : "/account" });
  };
}

function Done({ title, body, cta = "Take me in", children }: { title: string; body: ReactNode; cta?: string; children?: ReactNode }) {
  const enter = useEnter();
  return (
    <>
      <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full bg-[#e7f2ec] text-[#1B5E3F]">
        <Check className="size-6" />
      </div>
      <H1>{title}</H1>
      <Sub>{body}</Sub>
      {children}
      <GreenBtn onClick={enter}>{cta}</GreenBtn>
    </>
  );
}
/** After getting in: one nudge to add a way back in when there is none, never a wall. */
function AfterIn({ title, body }: { title: string; body: ReactNode }) {
  const data = useData();
  const lwa = data.lwa!;
  const acc = lwa.accounts.find((a) => a.id === lwa.session?.lwaId);
  const [backup, setBackup] = useState<"ask" | "form" | "skipped" | "added">("ask");
  const enter = useEnter();
  if (backup === "form") return <BackupStep later="Not now, take me in" onDone={(added) => (added ? setBackup("added") : enter())} />;
  const needs = acc && !acc.recovery && backup === "ask";
  return (
    <Done title={backup === "added" ? "You're all set" : title} body={backup === "added" ? "Your backup contact is saved. If you ever lose your email, you can still get in." : body} cta={needs ? "Not now, take me in" : "Take me in"}>
      {needs && (
        <>
          <Why title="Add a backup way in">One personal email or mobile number means a switched-off work address never locks you out.</Why>
          <GreenBtn onClick={() => setBackup("form")}>Add a way back in</GreenBtn>
          <div className="h-1.5" />
        </>
      )}
    </Done>
  );
}

function CreateForm({ email, first, last, from, needPassword, build, onCreated }: { email: string; first: string; last: string; from: string; needPassword: boolean; build: (base: Pick<CreateAccountInput, "email" | "firstName" | "lastName" | "password">) => CreateAccountInput; onCreated: () => void }) {
  const [firstName, setFirst] = useState(first);
  const [lastName, setLast] = useState(last);
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const r = lwaCreateAccount(build({ email, firstName, lastName, ...(needPassword ? { password } : {}) }));
        if (!r.ok) return setErr(r.error);
        onCreated();
      }}
    >
      <H1>Create your account</H1>
      <Sub>One account for every Lone Wolf product. It belongs to you, not to a brokerage.</Sub>
      <div className="flex gap-2.5">
        <div className="flex-1">
          <Field label="First name" value={firstName} onChange={setFirst} />
        </div>
        <div className="flex-1">
          <Field label="Last name" value={lastName} onChange={setLast} />
        </div>
      </div>
      <Locked label="Email" value={email} from={from} />
      {needPassword ? <Field label="Password (8 or more characters)" name="new-password" type="password" value={password} onChange={setPassword} /> : <p className="-mt-1 mb-3.5 text-[12.5px] text-[#6b7280]">No password needed: you sign in through your organisation. You can add one later.</p>}
      <Err>{err}</Err>
      <GreenBtn type="submit">Create account</GreenBtn>
      <Foot>Job title, region, time zone and language are filled in from your organisation and can be changed later.</Foot>
    </form>
  );
}

function SignInForm({ email, lockEmail, from, allowCode, cta, onDone, extra }: { email?: string; lockEmail?: boolean; from?: string; allowCode: boolean; cta: string; onDone: () => void; extra?: ReactNode }) {
  const [e, setE] = useState(email ?? "");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [code, setCode] = useState<{ id: string; sentTo: string } | null>(null);
  const sendCode = () => {
    const r = lwaRequestSignInCode(e);
    if (r.ok) setCode({ id: r.codeId, sentTo: r.sentTo });
  };
  if (code)
    return (
      <OtpStep
        sentTo={code.sentTo}
        codeId={code.id}
        onResend={sendCode}
        onBack={() => setCode(null)}
        onVerified={() => {
          const r = lwaSignInWithCode(code.id);
          if (!r.ok) return (setCode(null), setErr(r.error));
          onDone();
        }}
      />
    );
  return (
    <form
      onSubmit={(ev) => {
        ev.preventDefault();
        const r = lwaSignInPassword(e, password);
        if (!r.ok) return setErr(r.error);
        onDone();
      }}
    >
      {lockEmail ? <Locked label="Email" value={e} from={from ?? "from your invitation"} /> : <Field label="Email" type="email" value={e} onChange={setE} />}
      <Field label="Password" type="password" value={password} onChange={setPassword} />
      <Err>{err}</Err>
      <GreenBtn type="submit">{cta}</GreenBtn>
      {allowCode && (
        <GreenBtn variant="ghost" onClick={sendCode} disabled={!e}>
          Send me a code first
        </GreenBtn>
      )}
      <p className="mt-3 text-center text-[11.5px] text-[#9aa1a9]">Prototype: every seeded account's password is {DEMO_PASSWORD}</p>
      {extra}
    </form>
  );
}

// ---------- invitation ----------
function InviteFlow({ i, t, go }: { i: string | undefined; t: string | undefined; go: Go }) {
  const data = useData();
  const lwa = data.lwa!;
  const [step, setStep] = useState<"resolve" | "otp-other" | "otp-email" | "after" | "asked" | "alt">("resolve");
  const [code, setCode] = useState<{ id: string; sentTo: string } | null>(null);
  const [emailCode, setEmailCode] = useState<string | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    if (i) lwaOpenInvite(i);
  }, [i]);
  const b = resolveInvite(data, i, t, lwa.session);
  const inviter = "inv" in b ? data.people.find((p) => p.id === b.inv.sentBy) : undefined;
  const role = "user" in b ? ROLE_LABEL[b.user.roleId] : "";
  const ctx = "inv" in b ? (
    <>
      Invitation from <b className="text-[#374151]">{CLIENT_NAME}</b>
    </>
  ) : undefined;
  const accept = (codeId?: string) => {
    const r = lwaAcceptInvitation(i!, codeId);
    if (!r.ok) return setErr(r.error);
    setStep("after");
  };

  // A link without its mail token (copied, forwarded) shows the same screen whatever the address has behind it:
  // a code to the invited address first, then the right branch (critic X7).
  const gate = (b.kind === "sign-in" || b.kind === "create") && !b.emailProven && !emailCode;
  let body: ReactNode;
  if (step === "after") body = <AfterIn title="You're connected" body={<>Your account now reaches <Accent>{CLIENT_NAME}</Accent>. Your own transactions stay yours and stay where they are.</>} />;
  else if (step === "asked")
    body = (
      <>
        <H1>We've asked for a new one</H1>
        <Sub>{inviter?.name ?? "The person who invited you"} has been told. The new invitation will arrive by email.</Sub>
        <GreenBtn variant="ghost" onClick={() => go({ flow: "signin" })}>
          I already have an account: sign in
        </GreenBtn>
      </>
    );
  else if (gate && (b.kind === "sign-in" || b.kind === "create"))
    body =
      step === "otp-email" && code ? (
        <OtpStep title="Confirm your email" sentTo={code.sentTo} codeId={code.id} onBack={() => setStep("resolve")} onVerified={() => (setEmailCode(code.id), setStep("resolve"))} />
      ) : (
        <>
          <H1>Confirm your email first</H1>
          <Sub>
            {inviter?.name ?? "Someone"} invited <Accent>{b.inv.email}</Accent> to {CLIENT_NAME}. This link was copied rather than opened from the email, so we'll send that address a code.
          </Sub>
          <GreenBtn
            onClick={() => {
              const r = lwaRequestCode("verify-email", b.inv.email);
              if (r.ok) (setCode({ id: r.codeId, sentTo: r.sentTo }), setStep("otp-email"));
            }}
          >
            Send me a code
          </GreenBtn>
        </>
      );
  else if (b.kind === "sign-in") {
    body =
      step === "alt" ? (
        <>
          <H1>Use a different account</H1>
          <Sub>
            This invitation was sent to <Accent>{b.inv.email}</Accent>. To accept it with another Lone Wolf Account, sign in to that account. We'll confirm with a code sent to the invited address.
          </Sub>
          <SignInForm allowCode cta="Sign in" onDone={() => setStep("resolve")} extra={<Foot><TextLink onClick={() => setStep("resolve")}>Back</TextLink></Foot>} />
        </>
      ) : (
        <>
          <H1>Connect your existing account</H1>
          <Sub>
            {inviter?.name ?? "Someone"} added you to <Accent>{CLIENT_NAME}</Accent> as {role}. You already have a Lone Wolf Account, so there is nothing new to create.
          </Sub>
          <SignInForm
            email={b.inv.email}
            lockEmail
            allowCode={b.proof.emailCode}
            cta="Sign in and connect"
            onDone={() => accept()}
            extra={
              <>
                <Err>{err}</Err>
                <Foot>
                  Not your account? <TextLink onClick={() => setStep("alt")}>Use a different one</TextLink> · <TextLink onClick={() => go({ flow: "recover" })}>Can't get in</TextLink>
                  {!b.proof.emailCode && <span className="mt-1 block">A code to this address isn't offered for this account: use your password, or "Can't get in" for your backup contact.</span>}
                </Foot>
              </>
            }
          />
        </>
      );
  } else if (b.kind === "accept")
    body = (
      <>
        <H1>Connect to {CLIENT_NAME}</H1>
        <Sub>
          {inviter?.name ?? "Someone"} added you as {role}. You're signed in as <Accent>{b.account.email}</Accent>.
        </Sub>
        <Facts rows={[["Organisation", CLIENT_NAME], ["Your role", role], ["Your own transactions", "Stay yours"]]} />
        <Err>{err}</Err>
        <GreenBtn onClick={() => accept()}>Connect</GreenBtn>
        <Foot>
          <TextLink onClick={() => lwaSignOut()}>Not {b.account.firstName}? Switch account</TextLink>
        </Foot>
      </>
    );
  else if (b.kind === "signed-in-other") {
    body =
      step === "otp-other" && code ? (
        <OtpStep
          title="Confirm the invitation is yours"
          sentTo={code.sentTo}
          codeId={code.id}
          onBack={() => setStep("resolve")}
          why={<Why>The invitation went to a different address than the account you're signed in to, so we check that you can read it.</Why>}
          onVerified={() => accept(code.id)}
        />
      ) : (
        <>
          <H1>You're signed in to a different account</H1>
          <Sub>
            This invitation was sent to <Accent>{b.inv.email}</Accent>. You're signed in as <Accent>{b.account.email}</Accent>. Nothing has been changed and you are still signed in.
          </Sub>
          <Err>{err}</Err>
          <GreenBtn
            onClick={() => {
              const r = lwaRequestCode("accept-as-other", b.inv.id);
              if (!r.ok) return setErr(r.error);
              setCode({ id: r.codeId, sentTo: r.sentTo });
              setStep("otp-other");
            }}
          >
            Accept with {b.account.email}
          </GreenBtn>
          <GreenBtn variant="ghost" onClick={() => lwaSignOut()}>
            {b.invitedHasAccount ? `Sign in as ${b.inv.email} instead` : `Create an account for ${b.inv.email} instead`}
          </GreenBtn>
        </>
      );
  } else if (b.kind === "create") {
    body = (
      <CreateForm
        email={b.inv.email}
        first={b.user.firstName}
        last={b.user.lastName}
        from="from your invitation"
        needPassword
        build={(base) => ({ ...base, inviteId: b.inv.id, proof: b.emailProven ? { kind: "mail-token", inviteId: b.inv.id, token: t! } : { kind: "code", codeId: emailCode! } })}
        onCreated={() => setStep("after")}
      />
    );
  } else {
    const canAsk = (b.kind === "expired" || b.kind === "revoked") && b.canAskForNew;
    const title: Record<string, string> = { "not-found": "We can't find that invitation", revoked: "This invitation was withdrawn", superseded: "A newer invitation was sent", expired: "This invitation has expired", accepted: "This invitation was already used", deactivated: "This membership was turned off", "already-member": `You're already part of ${CLIENT_NAME}` };
    const enter = b.kind === "already-member";
    body = (
      <>
        <H1>{title[b.kind]}</H1>
        <Sub>{INVITE_NEXT[b.kind]}</Sub>
        {canAsk && (
          <GreenBtn
            onClick={() => {
              lwaRequestNewInvitation(i!);
              setStep("asked");
            }}
          >
            Ask for a new invitation
          </GreenBtn>
        )}
        {enter ? <EnterBtn /> : <GreenBtn variant={canAsk ? "ghost" : "solid"} onClick={() => go({ flow: "signin" })}>Sign in</GreenBtn>}
      </>
    );
  }
  return <StageCard ctx={ctx}>{body}</StageCard>;
}
function EnterBtn() {
  const enter = useEnter();
  return <GreenBtn onClick={enter}>Take me in</GreenBtn>;
}

// ---------- provider sign-in (SSO, or a first sign-in from a legacy product) ----------
function Working({ lines, onDone }: { lines: string[]; onDone: () => void }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (n >= lines.length) {
      onDone();
      return;
    }
    const id = setTimeout(() => setN((x) => x + 1), 550);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n]);
  return (
    <>
      <H1>Getting things ready</H1>
      <Sub>This takes a moment. There is nothing for you to fill in.</Sub>
      <ul className="mb-2 space-y-2.5 text-sm">
        {lines.map((l, i) => (
          <li key={l} className="flex items-center gap-2.5">
            {i < n ? <Check className="size-4 text-[#1B5E3F]" /> : i === n ? <Loader2 className="size-4 animate-spin text-[#6b7280]" /> : <span className="size-4 rounded-full border border-[#d8dce1]" />}
            <span className={i <= n ? "text-[#1f2933]" : "text-[#9aa1a9]"}>{l}</span>
          </li>
        ))}
      </ul>
    </>
  );
}
function SsoFlow({ idpId, presetId, go }: { idpId: string | undefined; presetId: string | undefined; go: Go }) {
  const data = useData();
  const lwa = data.lwa!;
  const idp = lwa.idps.find((x) => x.id === idpId);
  const preset = SSO_PRESETS.find((p) => p.id === presetId && p.idpId === idpId);
  const [a, setA] = useState<SsoAssertion | null>(preset?.assertion ?? null);
  const [step, setStep] = useState<"provider" | "working" | "branch" | "otp" | "release" | "after">(preset ? "working" : "provider");
  const [result, setResult] = useState<{ branch: SsoBranch["kind"]; created?: boolean } | null>(null);
  const [code, setCode] = useState<{ id: string; sentTo: string; use: "link" | "email" } | null>(null);
  const [emailCode, setEmailCode] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  if (!idp) return <StageCard><H1>Unknown sign-in provider</H1><Sub>{SSO_NEXT["unknown-provider"]}</Sub><GreenBtn onClick={() => go({ flow: "signin" })}>Sign in with email</GreenBtn></StageCard>;
  const ctx = (
    <>
      Signing in through <b className="text-[#374151]">{idp.name}</b>
    </>
  );
  const run = () => {
    const r = lwaSso(idp.id, a!);
    if (!r.ok) return (setErr(r.error), setStep("provider"));
    setResult(r);
    setStep(r.branch === "signed-in" || r.branch === "auto-create" || r.branch === "auto-link" ? "after" : "branch");
  };
  const legacy = idp.kind === "system";

  let body: ReactNode;
  if (step === "provider" || !a)
    body = (
      <>
        <p className="mb-3 rounded bg-[#241f3d] px-2.5 py-1.5 text-center text-[11px] font-semibold uppercase tracking-wide text-[#cfc9e8]">Simulated: {idp.name}'s own sign-in page</p>
        <H1>Who is signing in?</H1>
        <Sub>{legacy ? `Someone opens ${idp.name} for the first time after ${CLIENT_NAME} moved to the platform.` : `${idp.name} signs its people in and sends them to Lone Wolf.`}</Sub>
        <Err>{err}</Err>
        <div className="space-y-2">
          {SSO_PRESETS.filter((p) => p.idpId === idp.id).map((p) => (
            <button key={p.id} type="button" onClick={() => (setA(p.assertion), setStep("working"))} className="block w-full rounded-md border border-[#d8dce1] px-3.5 py-2.5 text-left hover:border-[#1B5E3F] hover:bg-[#f3f7f5]">
              <span className="block text-sm font-semibold">{p.label}</span>
              <span className="block text-xs text-[#6b7280]">{p.assertion.email}</span>
            </button>
          ))}
        </div>
      </>
    );
  else if (step === "working") body = <Working lines={[`Checking your ${idp.name} sign-in`, "Looking for your Lone Wolf Account", `Connecting you to ${CLIENT_NAME}`]} onDone={run} />;
  else if (step === "after")
    body = (
      <AfterIn
        title="You're in"
        body={
          result?.created ? (
            <>
              We set up a Lone Wolf Account for <Accent>{a.email}</Accent> from your {idp.name} sign-in. No password, no invitation. It is yours to keep.
            </>
          ) : result?.branch === "auto-link" ? (
            <>Your {idp.name} sign-in is connected to the Lone Wolf Account you already had. We emailed you to say so.</>
          ) : (
            <>Your {idp.name} sign-in is connected to your Lone Wolf Account.</>
          )
        }
      />
    );
  else {
    const b = resolveSso(data, idp.id, a);
    if (b.kind === "confirm-link") {
      const sendCode = (via: "primary" | "backup") => {
        const r = lwaRequestCode("confirm-sso-link", b.account.id, via);
        if (!r.ok) return setErr(r.error);
        setCode({ id: r.codeId, sentTo: r.sentTo, use: "link" });
        setStep("otp");
      };
      const confirm = (proof: Parameters<typeof lwaConfirmSsoLink>[2]) => {
        const r = lwaConfirmSsoLink(idp.id, a, proof);
        if (!r.ok) return (setErr(r.error), setStep("branch"));
        setResult({ branch: "signed-in" });
        setStep("after");
      };
      body =
        step === "otp" && code ? (
          <OtpStep sentTo={code.sentTo} codeId={code.id} onBack={() => setStep("branch")} onVerified={() => confirm({ kind: "code", codeId: code.id })} />
        ) : step === "release" ? (
          <>
            <H1>This isn't my account</H1>
            <Sub>
              If <Accent>{a.email}</Accent> used to belong to someone else at {idp.name}, we'll set up a new account for you. The earlier person keeps their account and everything in it, under a different sign-in address.
            </Sub>
            <Err>{err}</Err>
            <GreenBtn
              onClick={() => {
                const r = lwaReleaseEmail(idp.id, a);
                if (!r.ok) return setErr(r.error);
                setStep("working");
              }}
            >
              Set up a new account for me
            </GreenBtn>
            <GreenBtn variant="ghost" onClick={() => setStep("branch")}>
              Back
            </GreenBtn>
          </>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              confirm({ kind: "password", password });
            }}
          >
            <H1>Connect your existing account</H1>
            <Sub>
              There is already a Lone Wolf Account for <Accent>{maskEmail(a.email)}</Accent>. Confirm it's yours and we'll connect it to {idp.name}. You only do this once.
            </Sub>
            <Why title="Why confirm?">
              {idp.name} vouched for who you are, but not for this Lone Wolf Account. The account may reach other organisations and your own transactions, so only you can connect it.
            </Why>
            {b.proof.password && <Field label="Lone Wolf password" type="password" value={password} onChange={setPassword} />}
            <Err>{err}</Err>
            {b.proof.password && <GreenBtn type="submit">Confirm and connect</GreenBtn>}
            {b.proof.emailCode && (
              <GreenBtn variant={b.proof.password ? "ghost" : "solid"} onClick={() => sendCode("primary")}>
                Send a code to my email instead
              </GreenBtn>
            )}
            {b.proof.backupCode && (
              <GreenBtn variant="ghost" onClick={() => sendCode("backup")}>
                Send a code to my backup contact
              </GreenBtn>
            )}
            {!b.proof.emailCode && <p className="mt-3 text-center text-[12px] text-[#6b7280]">{b.proof.why}</p>}
            {b.proof.password && <p className="mt-3 text-center text-[11.5px] text-[#9aa1a9]">Prototype: every seeded account's password is {DEMO_PASSWORD}</p>}
            <Foot>
              {b.canRelease && (
                <>
                  <TextLink onClick={() => setStep("release")}>This isn't my account</TextLink> ·{" "}
                </>
              )}
              <TextLink onClick={() => go({ flow: "recover" })}>Can't get in</TextLink>
            </Foot>
          </form>
        );
    } else if (b.kind === "create-form") {
      const proven = b.emailProven || emailCode;
      body =
        !proven && step === "otp" && code ? (
          <OtpStep title="Confirm your email" sentTo={code.sentTo} codeId={code.id} onBack={() => setStep("branch")} onVerified={() => (setEmailCode(code.id), setStep("branch"))} />
        ) : !proven ? (
          <>
            <H1>Confirm your email first</H1>
            <Sub>
              We'll create your account for <Accent>{a.email}</Accent>. {b.why} One code and you're through.
            </Sub>
            <GreenBtn
              onClick={() => {
                const r = lwaRequestCode("verify-email", a.email!);
                if (r.ok) (setCode({ id: r.codeId, sentTo: r.sentTo, use: "email" }), setStep("otp"));
              }}
            >
              Send me a code
            </GreenBtn>
          </>
        ) : (
          <CreateForm
            email={a.email!}
            first={a.firstName}
            last={a.lastName}
            from={`from your ${idp.name} sign-in`}
            needPassword={false}
            build={(base) => (b.emailProven ? { ...base, proof: { kind: "idp", idpId: idp.id, assertion: a } } : { ...base, proof: { kind: "code", codeId: emailCode! }, idpJoin: { idpId: idp.id, assertion: a } })}
            onCreated={() => (setResult({ branch: "signed-in" }), setStep("after"))}
          />
        );
    } else if (b.kind === "blocked") {
      const admin = data.people.find((p) => p.role === "broker" && !p.inactive);
      body = (
        <>
          <H1>{b.reason === "deactivated" ? "This membership was turned off" : "One thing needs fixing first"}</H1>
          <Sub>{b.detail}</Sub>
          <Why title="Who can fix it">
            {b.reason === "needs-admin" || b.reason === "deactivated" ? `${admin?.name ?? "Your administrator"} at ${CLIENT_NAME} can sort this out from Users. They have been shown this in their list.` : `Ask ${idp.name} to add or verify your email address, then sign in again.`}
          </Why>
          <GreenBtn variant="ghost" onClick={() => go({ flow: "signin" })}>
            I have a Lone Wolf Account: sign in with email
          </GreenBtn>
        </>
      );
    } else body = <AfterIn title="You're in" body={<>Your {idp.name} sign-in is connected.</>} />;
  }
  return <StageCard ctx={ctx}>{body}</StageCard>;
}

// ---------- sign up ----------
function SignupFlow({ go }: { go: Go }) {
  const data = useData();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState<{ id: string; sentTo: string } | null>(null);
  const [step, setStep] = useState<"email" | "otp" | "create" | "invites" | "after" | "existing">("email");
  const [err, setErr] = useState("");
  const start = () => {
    const r = lwaStartSignup(email);
    if (!r.ok) return setErr(r.error);
    setErr("");
    setCode({ id: r.codeId, sentTo: r.sentTo });
    setStep("otp");
  };
  const pending = resolveSignup(data, email).pendingInvitations;
  let body: ReactNode;
  if (step === "email")
    body = (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          start();
        }}
      >
        <H1>Start with your email</H1>
        <Sub>We'll send a code. If you already have an account, the code signs you in. If you don't, you'll create one. You never have to know which.</Sub>
        <Field label="Email" type="email" value={email} onChange={setEmail} autoFocus />
        <Err>{err}</Err>
        <GreenBtn type="submit">Continue</GreenBtn>
        <Foot>
          <TextLink onClick={() => go({ flow: "signin" })}>Sign in with a password</TextLink>
        </Foot>
      </form>
    );
  else if (step === "otp" && code)
    body = (
      <OtpStep
        sentTo={code.sentTo}
        codeId={code.id}
        onResend={start}
        onBack={() => setStep("email")}
        why={<p className="-mt-3 mb-5 text-center text-[12.5px] text-[#6b7280]">No code after a minute? Some accounts can't be opened by an emailed code (for example when an organisation runs the mailbox). <TextLink onClick={() => go({ flow: "signin" })}>Sign in with your password</TextLink> or through your organisation instead.</p>}
        onVerified={() => {
          const r = lwaContinueSignup(code.id);
          if (!r.ok) return (setErr(r.error), setStep("email"));
          setStep(r.exists ? (pending.length ? "invites" : "existing") : "create");
        }}
      />
    );
  else if (step === "create")
    body = <CreateForm email={email.trim().toLowerCase()} first="" last="" from="confirmed just now" needPassword build={(base) => ({ ...base, proof: { kind: "code", codeId: code!.id } })} onCreated={() => setStep(pending.length ? "invites" : "after")} />;
  else if (step === "invites" && pending.length)
    body = (
      <>
        <H1>{CLIENT_NAME} invited you</H1>
        <Sub>There is an invitation waiting for this address. Connect now, or later from the email.</Sub>
        <GreenBtn onClick={() => go({ flow: "invite", i: pending[0]!.id })}>See the invitation</GreenBtn>
        <GreenBtn variant="ghost" onClick={() => setStep("after")}>
          Not now
        </GreenBtn>
      </>
    );
  else if (step === "existing") body = <AfterIn title="Welcome back" body="You already had an account on this address, so we signed you in." />;
  else body = <AfterIn title="Your account is ready" body="You have your own space for your own transactions. A brokerage or association can invite this account later without you creating another." />;
  return <StageCard>{body}</StageCard>;
}

function SigninFlow({ go }: { go: Go }) {
  const [done, setDone] = useState(false);
  return (
    <StageCard>
      {done ? (
        <AfterIn title="You're in" body="Signed in." />
      ) : (
        <>
          <H1>Sign in</H1>
          <Sub>One account for every Lone Wolf product.</Sub>
          <SignInForm
            allowCode
            cta="Sign in"
            onDone={() => setDone(true)}
            extra={
              <Foot>
                <TextLink onClick={() => go({ flow: "recover" })}>Can't get into your email?</TextLink> · <TextLink onClick={() => go({ flow: "signup" })}>New here</TextLink>
              </Foot>
            }
          />
        </>
      )}
    </StageCard>
  );
}

function RecoverFlow({ go }: { go: Go }) {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [codeId, setCodeId] = useState<string | null>(null);
  const [step, setStep] = useState<"email" | "otp" | "in">("email");
  const [err, setErr] = useState("");
  return (
    <StageCard>
      {step === "email" && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const r = lwaStartRecovery(email);
            if (r.ok) (setCodeId(r.codeId), setStep("otp"));
          }}
        >
          <H1>Get back in</H1>
          <Sub>Enter the email you used to sign in with, even if you can't open it any more. If the account has a backup contact, we'll send a code there.</Sub>
          <Field label="Sign-in email" type="email" value={email} onChange={setEmail} autoFocus />
          <Err>{err}</Err>
          <GreenBtn type="submit" disabled={!email}>
            Send a code to my backup contact
          </GreenBtn>
          <Foot>
            <TextLink onClick={() => go({ flow: "signin" })}>Back to sign in</TextLink>
          </Foot>
        </form>
      )}
      {step === "otp" && codeId && (
        <OtpStep
          sentTo="your backup contact"
          codeId={codeId}
          onBack={() => setStep("email")}
          why={
            <Why title="No code?">
              If nothing arrives, the account has no backup contact that can be used yet. Lone Wolf support can verify you another way (not built in this prototype).
            </Why>
          }
          onVerified={() => {
            const r = lwaSignInWithCode(codeId);
            if (!r.ok) return (setErr(r.error), setStep("email"));
            setStep("in");
          }}
        />
      )}
      {step === "in" && (
        <>
          <H1>You're back in</H1>
          <Sub>Your account and everything in it is where you left it. Move your sign-in to an email you can open, so this doesn't happen again.</Sub>
          <GreenBtn onClick={() => void navigate({ to: "/account" })}>Change my sign-in email</GreenBtn>
          <EnterGhost />
        </>
      )}
    </StageCard>
  );
}
function EnterGhost() {
  const enter = useEnter();
  return (
    <GreenBtn variant="ghost" onClick={enter}>
      Not now, take me in
    </GreenBtn>
  );
}

function CancelFlow({ t, go }: { t: string | undefined; go: Go }) {
  const [res, setRes] = useState<string | null>(null);
  useEffect(() => {
    const r = lwaCancelEmailChange(t ?? "");
    setRes(r.ok ? "ok" : r.error);
  }, [t]);
  return (
    <StageCard>
      <H1>{res === "ok" ? "Change cancelled" : "Nothing to cancel"}</H1>
      <Sub>{res === "ok" ? "Your sign-in email stays as it was. If you didn't ask for the change, change your password now." : res}</Sub>
      <GreenBtn onClick={() => go({ flow: "signin" })}>Sign in</GreenBtn>
    </StageCard>
  );
}

export function LwaFlow({ search, go }: { search: LwaSearch; go: Go }) {
  // A new link is a new visit: remount so no step from the previous flow leaks in.
  const key = JSON.stringify(search);
  switch (search.flow) {
    case "invite":
      return <InviteFlow key={key} i={search.i} t={search.t} go={go} />;
    case "sso":
      return <SsoFlow key={key} idpId={search.idp} presetId={search.p} go={go} />;
    case "signup":
      return <SignupFlow key={key} go={go} />;
    case "recover":
      return <RecoverFlow key={key} go={go} />;
    case "cancel":
      return <CancelFlow key={key} t={search.t} go={go} />;
    default:
      return <SigninFlow key={key} go={go} />;
  }
}
