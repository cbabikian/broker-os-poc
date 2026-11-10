/**
 * Phase 5: the way in. /lwa?flow=invite&i=…&t=… (an invitation link), flow=sso&idp=… (a sign-in arriving from a
 * provider or a legacy product), flow=signup, flow=signin, flow=recover. Standalone screens (the person is not
 * inside yet) beside a prototype inbox that shows what they would receive. Fictional data; nothing is sent.
 */
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Clock, Mail, MessageSquare } from "lucide-react";
import { lwaAdvanceClock, lwaSignOut } from "@/domain/actions";
import { lwaNow } from "@/domain/lwa";
import { useData } from "@/domain/store";
import { LwaFlow, type LwaSearch } from "@/features/lwa/LwaFlow";

const FLOWS = ["invite", "sso", "signup", "signin", "recover", "cancel"] as const;
export const Route = createFileRoute("/lwa")({
  head: () => ({ meta: [{ title: "Lone Wolf Account | prototype" }] }),
  validateSearch: (s: Record<string, unknown>): LwaSearch => {
    const str = (k: string) => (typeof s[k] === "string" && s[k] ? { [k]: s[k] as string } : {});
    return { ...(FLOWS.includes(s["flow"] as never) ? { flow: s["flow"] as LwaSearch["flow"] } : {}), ...str("i"), ...str("t"), ...str("idp"), ...str("p") } as LwaSearch;
  },
  component: LwaPage,
});

function LwaPage() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const data = useData();
  const lwa = data.lwa!;
  const go = (s: LwaSearch) => void navigate({ to: "/lwa", search: s });
  const acc = lwa.accounts.find((a) => a.id === lwa.session?.lwaId);
  return (
    <div className="min-h-screen bg-[#f7f8fa] font-sans">
      <div className="flex flex-wrap items-center gap-2.5 bg-[#241f3d] px-3.5 py-2 text-xs text-[#cfc9e8]">
        <strong className="font-semibold text-white">Prototype</strong>
        <Link to="/scenarios" className="inline-flex items-center gap-1 rounded border border-[#4c4470] px-2.5 py-1 hover:bg-white/10">
          <ArrowLeft className="size-3" /> Scenarios
        </Link>
        <Link to="/users" className="rounded border border-[#4c4470] px-2.5 py-1 hover:bg-white/10">
          Admin: Users
        </Link>
        <span className="flex-1" />
        <span className="text-[#a99fd4]">{acc ? `Signed in: ${acc.email ?? `${acc.firstName} ${acc.lastName} (no email)`}` : "Signed out"}</span>
        {acc && (
          <button type="button" onClick={() => lwaSignOut()} className="rounded border border-[#4c4470] px-2.5 py-1 hover:bg-white/10">
            Sign out
          </button>
        )}
      </div>
      <div className="mx-auto grid max-w-5xl gap-8 px-4 pb-20 pt-12 lg:grid-cols-[1fr_340px]">
        <LwaFlow search={search} go={go} />
        <aside aria-label="Prototype inbox" className="text-[13px]">
          <div className="rounded-xl border border-dashed border-[#c9c4e0] bg-white/70 p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6b6590]">Prototype inbox</p>
            <p className="mt-0.5 text-xs text-[#6b7280]">What the person would receive by email or text. Nothing is really sent.</p>
            <div className="mt-3 flex items-center gap-2 text-xs text-[#6b7280]">
              <Clock className="size-3.5" />
              <span>
                Identity clock: {lwaNow(data).slice(0, 10)}
                {lwa.clockOffsetDays ? ` (+${lwa.clockOffsetDays} days)` : ""}
              </span>
              <span className="flex-1" />
              {[1, 7, 14].map((d) => (
                <button key={d} type="button" onClick={() => lwaAdvanceClock(d)} className="rounded border border-[#d8dce1] px-1.5 py-0.5 hover:bg-[#f1f3f5]" title={`Move the identity clock forward ${d} day${d > 1 ? "s" : ""} (invitations expire after 14, waits last 7)`}>
                  +{d}d
                </button>
              ))}
            </div>
            <ul className="mt-3 max-h-[560px] space-y-2 overflow-auto">
              {lwa.outbox.slice(0, 12).map((m) => (
                <li key={m.id} className="rounded-lg border border-[#e5e7eb] bg-white p-2.5">
                  <p className="flex items-center gap-1.5 text-[11px] text-[#6b7280]">
                    {m.channel === "sms" ? <MessageSquare className="size-3" /> : <Mail className="size-3" />}
                    <span className="min-w-0 truncate">To {m.to}</span>
                    <span className="ml-auto shrink-0">{m.at.slice(0, 10)}</span>
                  </p>
                  <p className="mt-0.5 font-semibold text-[#1f2933]">{m.kind === "code" ? "Your Lone Wolf code" : m.subject}</p>
                  {m.code && <p className="my-1 inline-block rounded bg-[#f1f3f5] px-2 py-0.5 font-mono text-base font-semibold tracking-[0.2em] text-[#123A28]">{m.code}</p>}
                  <p className="text-xs text-[#4b5563]">{m.body}</p>
                  {m.link && (
                    <button
                      type="button"
                      onClick={() => go(m.link!.flow === "invite" ? { flow: "invite", ...(m.link!.i ? { i: m.link!.i } : {}), ...(m.link!.t ? { t: m.link!.t } : {}) } : { flow: "cancel", ...(m.link!.t ? { t: m.link!.t } : {}) })}
                      className="mt-1.5 rounded bg-[#1B5E3F] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#164B32]"
                    >
                      {m.link.flow === "invite" ? "Open the invitation" : "Cancel this change"}
                    </button>
                  )}
                </li>
              ))}
              {lwa.outbox.length === 0 && <li className="text-xs text-[#6b7280]">Nothing yet.</li>}
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}
