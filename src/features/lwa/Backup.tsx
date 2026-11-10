/**
 * Phase 5 (recovery-contact): "Add a way back in". A personal email or a mobile number, verified by a code, so a
 * person who signs in with a work address is not locked out when that address is switched off.
 */
import { useState } from "react";
import { lwaRequestCode, lwaSetRecovery, lwaSnoozeRecovery } from "@/domain/actions";
import { backupWarnings, isManagedEmail, RECOVERY_WAIT_DAYS } from "@/domain/lwa";
import { useData } from "@/domain/store";
import { Err, Field, Foot, GreenBtn, H1, OtpStep, Sub, TextLink, Why } from "./ui";

export function BackupStep({ onDone, later = "I'll do this later" }: { onDone: (added: boolean) => void; later?: string }) {
  const data = useData();
  const lwa = data.lwa!;
  const acc = lwa.accounts.find((a) => a.id === lwa.session?.lwaId);
  const [kind, setKind] = useState<"phone" | "email">("phone");
  const [value, setValue] = useState("");
  const [err, setErr] = useState("");
  const [code, setCode] = useState<{ id: string; sentTo: string } | null>(null);
  if (!acc) return <Sub>Sign in first.</Sub>;
  const work = isManagedEmail(lwa, acc.email);
  const during = Boolean(lwa.session?.duringCreation) && !acc.recovery;
  const warnings = kind === "email" && value.includes("@") ? backupWarnings(lwa, acc, { email: value }) : [];
  const sendCode = () => {
    const r = lwaRequestCode("verify-backup", `${acc.id}|${kind === "email" ? value.trim().toLowerCase() : value.trim()}`);
    if (!r.ok) return setErr(r.error);
    setErr("");
    setCode({ id: r.codeId, sentTo: r.sentTo });
  };
  if (code)
    return (
      <OtpStep
        title="Confirm we can reach you there"
        sentTo={code.sentTo}
        codeId={code.id}
        onResend={sendCode}
        onBack={() => setCode(null)}
        onVerified={() => {
          const r = lwaSetRecovery(kind === "email" ? { email: value } : { phone: value }, code.id);
          if (!r.ok) {
            setCode(null);
            return setErr(r.error);
          }
          onDone(true);
        }}
      />
    );
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        sendCode();
      }}
    >
      <H1>Add a way back in</H1>
      <Sub>If you ever lose access to {acc.email ?? "your email"}, this is how you get back to your account and your transactions.</Sub>
      {work && (
        <Why title="Work emails get switched off">
          You sign in with an address your brokerage runs. If you move brokerages, that mailbox goes away and your account would go with it. A personal contact keeps it yours.
        </Why>
      )}
      <div className="mb-4 grid grid-cols-2 gap-1 rounded-md bg-[#f1f3f5] p-1 text-[13px] font-semibold">
        {(["phone", "email"] as const).map((k) => (
          <button key={k} type="button" onClick={() => (setKind(k), setValue(""), setErr(""))} className={k === kind ? "rounded bg-white py-2 text-[#123A28] shadow-sm" : "py-2 text-[#6b7280]"}>
            {k === "phone" ? "Mobile number" : "Personal email"}
          </button>
        ))}
      </div>
      {kind === "phone" ? <Field label="Mobile number" name="backup-phone" value={value} onChange={setValue} placeholder="512-555-0100" /> : <Field label="Personal email" name="backup-email" type="email" value={value} onChange={setValue} placeholder="you@yourmail.example" />}
      {warnings.map((w) => (
        <p key={w} className="-mt-1 mb-3 text-[12.5px] text-[#7a5418]">
          {w}
        </p>
      ))}
      <Err>{err}</Err>
      <GreenBtn type="submit" disabled={!value.trim()}>
        Send me a code
      </GreenBtn>
      {!during && <p className="mt-3 text-center text-[12px] text-[#6b7280]">For your protection a new backup contact can be used to get back in after {RECOVERY_WAIT_DAYS} days (the current one keeps working until then), and we tell your sign-in address it was added.</p>}
      <Foot>
        <TextLink
          onClick={() => {
            lwaSnoozeRecovery();
            onDone(false);
          }}
        >
          {later}
        </TextLink>
      </Foot>
    </form>
  );
}
