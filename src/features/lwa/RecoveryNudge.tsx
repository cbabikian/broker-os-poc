/**
 * Phase 5 (recovery-contact): one quiet line on Home for a person who signs in with a work address and has no
 * backup contact. Snoozable; never a wall (critic P18).
 */
import { Link } from "@tanstack/react-router";
import { LifeBuoy, X } from "lucide-react";
import { lwaSnoozeRecovery } from "@/domain/actions";
import { lwaNow, recoveryNudge } from "@/domain/lwa";
import { useActor, useData } from "@/domain/store";
import { TraceTag } from "@/trace/TraceUI";

export function RecoveryNudge() {
  const data = useData();
  const actor = useActor();
  const lwa = data.lwa;
  const acc = lwa?.accounts.find((a) => a.personId === actor.id);
  if (!lwa || !acc || lwa.session?.lwaId !== acc.id) return null;
  const kind = recoveryNudge(lwa, acc, lwaNow(data));
  if (kind !== "work-email") return null;
  return (
    <div data-testid="recovery-nudge" className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-warn/30 bg-warn-soft/50 px-4 py-2.5 text-sm">
      <LifeBuoy className="size-4 text-warn" />
      <span className="min-w-[240px] flex-1">
        You sign in with a work address ({acc.email}). If it is ever switched off you would lose your account. Add a personal email or mobile as a way back in.
      </span>
      <Link to="/account" className="font-semibold text-primary hover:underline">
        Add a way back in
      </Link>
      <TraceTag id="recovery-contact" />
      <button type="button" aria-label="Remind me later" title="Remind me in two weeks" onClick={() => lwaSnoozeRecovery()} className="rounded p-1 text-muted-foreground hover:bg-secondary">
        <X className="size-4" />
      </button>
    </div>
  );
}
