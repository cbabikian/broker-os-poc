/**
 * Phase 7 (Rules): brokerage policies set once: required details before submit, the start-the-file deadline, and how
 * long a departed agent's files are kept. The managing broker changes them (checked in the domain); others read them.
 */
import { useState } from "react";
import { toast } from "sonner";
import { Btn, Card, Chip } from "@/components/kit";
import { setCapTracking, setPolicy } from "@/domain/actions";
import { can } from "@/domain/permissions";
import { useActor, useData } from "@/domain/store";
import { TraceTag } from "@/trace/TraceUI";

export function PoliciesPanel() {
  const data = useData();
  const actor = useActor();
  const edit = can(actor, "settings.manage");
  const st = data.settings;
  const [hours, setHours] = useState(String(st.startDeadlineHours ?? 48));
  const [years, setYears] = useState(String(st.retentionYears ?? 5));
  const addr = (st.requiredDetails ?? []).includes("address");
  const save = () => {
    const r = setPolicy({ startDeadlineHours: Number(hours), retentionYears: Number(years) });
    if (r.ok) toast.success("Policies saved"); else toast.error(r.error);
  };
  return (
    <div id="policies" className="mb-4 scroll-mt-24">
      <Card title={<span className="flex items-center gap-2">Your policies <TraceTag id="required-details" /><TraceTag id="start-file-deadline" /></span>}
        action={edit ? <Chip tone="brand">You set these</Chip> : <Chip tone="muted">Set by the managing broker</Chip>}>
        <dl className="grid gap-4 text-sm md:grid-cols-3" data-testid="policies">
          <div>
            <dt className="font-semibold">Required before submit</dt>
            <dd className="mt-1 flex items-center gap-2">
              <input type="checkbox" aria-label="Property address required" checked={addr} disabled={!edit}
                onChange={(e) => { const r = setPolicy({ requiredDetails: e.target.checked ? ["address"] : [] }); if (!r.ok) toast.error(r.error); }} />
              Property address
            </dd>
            <dd className="mt-1 text-xs text-muted-foreground">The file asks for it every time it opens, and submit names it until it's set. Not exemptible.</dd>
          </div>
          <div>
            <dt className="font-semibold">Start the file within</dt>
            <dd className="mt-1 flex items-center gap-2">
              <input aria-label="Start-the-file hours" className="w-20 rounded-lg border border-border bg-surface px-2 py-1" value={hours} disabled={!edit} onChange={(e) => setHours(e.target.value)} /> hours
            </dd>
            <dd className="mt-1 text-xs text-muted-foreground">Of a listing going on the market or a purchase going under contract. Flagged to the agent and staff.</dd>
          </div>
          <div>
            <dt className="font-semibold">Keep a departed agent's files</dt>
            <dd className="mt-1 flex items-center gap-2">
              <input aria-label="Retention years" className="w-20 rounded-lg border border-border bg-surface px-2 py-1" value={years} disabled={!edit} onChange={(e) => setYears(e.target.value)} /> years
            </dd>
            <dd className="mt-1 text-xs text-muted-foreground">Exemptions follow each checklist item below: only items marked exemptible can be exempted.</dd>
          </div>
        </dl>
        <label className="mt-4 flex items-center gap-2 text-sm" data-testid="cap-switch">
          <input type="checkbox" aria-label="Cap tracking" checked={Boolean(st.capTracking)} disabled={!edit} onChange={(e) => setCapTracking(e.target.checked)} />
          <span><b>Cap tracking</b> <span className="text-muted-foreground">On by default: the last split is cut to what's left on each agent's cap, and agent and broker are told.</span></span>
        </label>
        {edit && <div className="mt-3"><Btn size="sm" onClick={save}>Save policies</Btn></div>}
      </Card>
    </div>
  );
}
