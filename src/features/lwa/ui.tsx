/**
 * Phase 5: the small pieces every onboarding screen is built from. The look follows the earlier "LWA Onboarding v2:
 * detect, don't ask" proposal (one card, the Lone Wolf wordmark, one green action).
 */
import { useState, type ReactNode } from "react";
import { Lock } from "lucide-react";
import { cn } from "@/lib/utils";
import { lwaVerifyCode } from "@/domain/actions";

export function StageCard({ ctx, children }: { ctx?: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-[408px]">
      <div className="rounded-xl bg-white px-8 pb-9 pt-10 text-[15px] leading-normal text-[#1f2933] shadow-[0_1px_2px_rgba(16,24,40,.04),0_8px_28px_rgba(16,24,40,.07)] sm:px-10">
        <p className="mb-1.5 text-center font-serif text-[38px] font-bold leading-tight tracking-tight text-[#123A28]">Lone Wolf</p>
        <p className="mb-6 border-b border-[#eef0f2] pb-[18px] text-center text-xs text-[#6b7280]">{ctx ?? "One account for every Lone Wolf product"}</p>
        {children}
      </div>
    </div>
  );
}
export const H1 = ({ children }: { children: ReactNode }) => <h1 className="mb-2.5 text-center text-[21px] font-bold leading-snug text-[#111827]">{children}</h1>;
export const Sub = ({ children }: { children: ReactNode }) => <p className="mb-6 text-center text-sm text-[#4b5563]">{children}</p>;
export const Accent = ({ children }: { children: ReactNode }) => <span className="font-medium text-[#1B5E3F]">{children}</span>;

export function Field({ label, value, onChange, type = "text", placeholder, autoFocus, name }: { label: string; value: string; onChange: (v: string) => void; type?: string; placeholder?: string; autoFocus?: boolean; name?: string }) {
  return (
    <div className="relative mb-3.5">
      <label className="absolute -top-[7px] left-2.5 bg-white px-1.5 text-[11px] text-[#6b7280]">{label}</label>
      <input
        aria-label={label}
        name={name ?? label.toLowerCase().replace(/[^a-z]+/g, "-")}
        type={type}
        value={value}
        autoFocus={autoFocus}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-md border border-[#d8dce1] bg-white px-3.5 py-[13px] text-sm text-[#1f2933] outline-none placeholder:text-[#9aa1a9] focus:border-[#1B5E3F] focus:shadow-[0_0_0_3px_rgba(27,94,63,.12)]"
      />
    </div>
  );
}
export function Locked({ label, value, from }: { label: string; value: string; from: string }) {
  return (
    <div className="relative mb-3.5">
      <span className="absolute -top-[7px] left-2.5 bg-white px-1.5 text-[11px] text-[#6b7280]">{label}</span>
      <div className="flex items-center justify-between gap-2.5 rounded-md border border-[#d8dce1] bg-[#fafbfc] px-3.5 py-[13px] text-sm text-[#374151]">
        <span className="min-w-0 truncate">{value}</span>
        <span className="flex shrink-0 items-center gap-1 text-[11px] text-[#6b7280]">
          <Lock className="size-3" /> {from}
        </span>
      </div>
    </div>
  );
}
export function GreenBtn({ children, onClick, disabled, variant = "solid", type = "button" }: { children: ReactNode; onClick?: () => void; disabled?: boolean; variant?: "solid" | "ghost"; type?: "button" | "submit" }) {
  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "mt-1 block w-full rounded-md px-3.5 py-3.5 text-[15px] font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-50",
        variant === "solid" ? "bg-[#1B5E3F] text-white hover:bg-[#164B32]" : "mt-2.5 border border-[#d8dce1] bg-white text-[#1B5E3F] hover:bg-[#f3f7f5]",
      )}
    >
      {children}
    </button>
  );
}
export const TextLink = ({ children, onClick }: { children: ReactNode; onClick: () => void }) => (
  <button type="button" onClick={onClick} className="font-medium text-[#1B5E3F] underline-offset-2 hover:underline">
    {children}
  </button>
);
export const Foot = ({ children }: { children: ReactNode }) => <p className="mt-5 text-center text-[13px] text-[#6b7280]">{children}</p>;
export const Err = ({ children }: { children?: ReactNode }) => (children ? <p role="alert" className="-mt-1 mb-3 text-[12.5px] text-[#9b2c2c]">{children}</p> : null);
/** The amber "why" box. */
export const Why = ({ title, children }: { title?: string; children: ReactNode }) => (
  <div className="mb-5 rounded-md border border-[#f0ddbd] bg-[#fdf4e7] px-3.5 py-3 text-[13px] text-[#7a5418]">
    {title && <p className="mb-0.5 font-semibold">{title}</p>}
    {children}
  </div>
);
export const Facts = ({ rows }: { rows: Array<[string, ReactNode]> }) => (
  <dl className="mb-5 divide-y divide-[#eef0f2] rounded-md border border-[#eef0f2] text-[13px]">
    {rows.map(([k, v]) => (
      <div key={k} className="flex items-baseline justify-between gap-3 px-3.5 py-2">
        <dt className="text-[#6b7280]">{k}</dt>
        <dd className="min-w-0 truncate text-right font-medium text-[#1f2933]">{v}</dd>
      </div>
    ))}
  </dl>
);

/** Six-digit code step. The code is in the prototype inbox beside the card. */
export function OtpStep({ title = "Enter the code", sentTo, codeId, onVerified, onResend, onBack, why }: { title?: string; sentTo: string; codeId: string; onVerified: () => void; onResend?: () => void; onBack?: () => void; why?: ReactNode }) {
  const [v, setV] = useState("");
  const [err, setErr] = useState("");
  const submit = () => {
    const r = lwaVerifyCode(codeId, v);
    if (!r.ok) return setErr(r.error);
    onVerified();
  };
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <H1>{title}</H1>
      <Sub>
        We sent a 6-digit code to <Accent>{sentTo}</Accent>. It works for 10 minutes.
      </Sub>
      {why}
      <Field label="6-digit code" name="code" value={v} onChange={(x) => (setErr(""), setV(x.replace(/\D/g, "").slice(0, 6)))} autoFocus placeholder="••••••" />
      <Err>{err}</Err>
      <GreenBtn type="submit" disabled={v.length !== 6}>
        Continue
      </GreenBtn>
      <Foot>
        {onResend && <TextLink onClick={onResend}>Send a new code</TextLink>}
        {onResend && onBack && " · "}
        {onBack && <TextLink onClick={onBack}>Back</TextLink>}
      </Foot>
    </form>
  );
}
