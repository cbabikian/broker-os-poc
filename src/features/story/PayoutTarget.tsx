/** Phase 7 (setup): where approved payouts are recorded. The managing broker chooses; posting to QuickBooks is not built. */
import { toast } from "sonner";
import { Card, Chip, Segmented } from "@/components/kit";
import { setPayoutTarget } from "@/domain/actions";
import { can } from "@/domain/permissions";
import { useActor, useData } from "@/domain/store";

export function PayoutTarget() {
  const data = useData();
  const actor = useActor();
  if (!can(actor, "settings.manage")) return null;
  const t = data.settings.payoutTarget;
  return (
    <Card className="mb-4" title="Where approved payouts are recorded" action={<Chip tone="muted">Posting to QuickBooks: Not built</Chip>}>
      <div className="flex flex-wrap items-center gap-3 text-sm" data-testid="payout-target">
        <Segmented value={t ?? ("" as never)} onChange={(v) => { const r = setPayoutTarget(v as "backoffice" | "quickbooks"); if (!r.ok) toast.error(r.error); }}
          options={[{ value: "backoffice", label: "Lone Wolf Back Office" }, { value: "quickbooks", label: "QuickBooks" }]} />
        {!t && <span className="text-muted-foreground">Not chosen yet.</span>}
      </div>
    </Card>
  );
}
