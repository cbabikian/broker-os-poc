/**
 * Lab 4a-exploratory H4 (hypothesis): standing waivers. A broker-set rule that waives one required item on every
 * matching deal in an office, with a record and an expiry, plus suggestions where the same item keeps being
 * exempted. Nobody asked for this: the evidence is agents calling for exemptions on land / manufactured-home
 * deals while the closing coordinator stops closings (VRS), exemptible rules in every production site (RULES)
 * and "there's never going to be a perfect checklist" (Gong call 31). It covers the repeat case only; the first
 * request still goes through a person (critic P4), which the trace says.
 */
import { useState } from "react";
import { ShieldOff } from "lucide-react";
import { BrokerOSTag, Btn, Card, Chip, EmptyState, PersonChip, Select } from "@/components/kit";
import { addStandingWaiver, retireStandingWaiver } from "@/domain/actions";
import { officeOf, personOf, shortDate } from "@/domain/format";
import { suggestStandingWaivers } from "@/domain/lab";
import { can, canIn } from "@/domain/permissions";
import { activeWaivers, allRules, CONDITION_BECAUSE } from "@/domain/requirements";
import { useActor, useData } from "@/domain/store";
import type { ConditionKey } from "@/domain/types";
import { TraceTag } from "@/trace/TraceUI";

const CONDITIONS: ConditionKey[] = ["land", "manufactured", "inHouse", "financed", "hoa", "floodZone", "pre1978", "coopBroker", "shortSale", "sellerFinanced", "waterDistrict"];
const condLabel = (k: ConditionKey) => CONDITION_BECAUSE[k] ?? k;

export function StandingWaiversPanel() {
  const data = useData();
  const actor = useActor();
  // Critic X6: only exemptible items can carry a standing waiver; non-exemptible ones stay per deal.
  const rules = allRules(data).filter((r) => r.level === "required" && r.exemptible && !r.txId);
  const ruleOf = (id: string) => rules.find((r) => r.id === id);
  const all = data.settings.standingWaivers ?? [];
  const active = activeWaivers(data);
  const suggestions = suggestStandingWaivers(data);
  const [ruleId, setRuleId] = useState(rules[0]?.id ?? "");
  const [when, setWhen] = useState<ConditionKey>("land");
  const [officeId, setOfficeId] = useState<string>("all");
  const [reason, setReason] = useState("");
  const [expires, setExpires] = useState(new Date(new Date(data.now).getTime() + 180 * 86_400_000).toISOString().slice(0, 10));
  const rule = ruleOf(ruleId);
  const right = rule?.mandatory ? "review.mandatory" : "review.waive";
  const mayAdd = rule ? (officeId === "all" ? can(actor, right) : canIn(actor, right, officeId)) : false;
  const mayRetire = (w: (typeof all)[number]) => {
    const r = ruleOf(w.ruleId);
    const rt = r?.mandatory ? "review.mandatory" : "review.waive";
    return w.officeId === "all" ? can(actor, rt) : canIn(actor, rt, w.officeId);
  };
  const submit = () => {
    if (!addStandingWaiver({ ruleId, when, officeId, reason, expiresAt: expires })) return;
    setReason("");
  };
  return (
    <div className="space-y-4">
      <Card
        pad={false}
        title={`Standing waivers · ${active.length} active`}
        action={
          <span className="flex items-center gap-2">
            <Chip tone="brand">Hypothesis</Chip>
            <TraceTag id="standing-waivers" />
            <BrokerOSTag />
          </span>
        }
      >
        <div className="border-b border-border px-4 py-2 text-xs text-muted-foreground">
          A standing waiver exempts one required item on every deal that matches a condition, in one office or all,
          until it expires. It is applied when the file is read and snapshotted when the file is submitted, so a
          filed file keeps its record. A reviewer with the make-mandatory right can still insist on the item on one
          deal. A file already submitted keeps whatever was snapshotted; nothing new is derived on it. It covers the
          repeat case only: the first request for a new situation still goes to a person.
        </div>
        {all.length === 0 ? (
          <div className="p-4">
            <EmptyState title="No standing waivers" body="Add one below, or accept a suggestion." />
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {all.map((w) => {
              const r = ruleOf(w.ruleId);
              const live = active.includes(w);
              return (
                <li key={w.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5 text-sm">
                  <Chip tone={live ? "ok" : "muted"}>{w.retiredAt ? "Retired" : live ? "Active" : "Expired"}</Chip>
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{r?.title ?? w.ruleId}</span>
                    <span className="block text-xs text-muted-foreground">
                      when {condLabel(w.when).toLowerCase()} · {w.officeId === "all" ? "all offices" : officeOf(data, w.officeId)?.name} · {w.reason} · until {shortDate(w.expiresAt)}
                    </span>
                  </span>
                  <PersonChip person={personOf(data, w.by)} sub="set by" />
                  {live && mayRetire(w) && (
                    <Btn size="sm" variant="outline" onClick={() => retireStandingWaiver(w.id)}>
                      <ShieldOff className="size-3" /> Retire
                    </Btn>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Card title="Suggested: the same item keeps getting exempted" pad={false}>
        {suggestions.length === 0 ? (
          <div className="p-4">
            <EmptyState title="No pattern yet" body="Suggestions appear once an item is exempted on two deals by two people (or three deals) that share a condition." />
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {suggestions.map((s) => {
              const r = ruleOf(s.ruleId);
              const rt = r?.mandatory ? "review.mandatory" : "review.waive";
              return (
                <li key={`${s.ruleId}|${s.when}|${s.officeId}`} className="flex flex-wrap items-center gap-3 px-4 py-2.5 text-sm">
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{r?.title ?? s.ruleId}</span>
                    <span className="block text-xs text-muted-foreground">
                      when {condLabel(s.when).toLowerCase()} · {officeOf(data, s.officeId)?.name} · exempted on {s.deals} deals by {s.requesters} {s.requesters === 1 ? "person" : "people"}
                    </span>
                  </span>
                  {canIn(actor, rt, s.officeId) && (
                    <Btn
                      size="sm"
                      onClick={() => addStandingWaiver({ ruleId: s.ruleId, when: s.when, officeId: s.officeId, reason: `Repeated exemption (${s.deals} deals)`, expiresAt: expires })}
                    >
                      Make it standing
                    </Btn>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Card title="Add a standing waiver">
        <div className="flex flex-wrap items-end gap-2">
          <Select label="Item" value={ruleId} onChange={setRuleId} options={rules.map((r) => ({ value: r.id, label: `${r.title}${r.mandatory ? " (office mandatory)" : ""}` }))} />
          <Select label="When" value={when} onChange={setWhen} options={CONDITIONS.map((k) => ({ value: k, label: condLabel(k) }))} />
          <Select label="Office" value={officeId} onChange={setOfficeId} options={[{ value: "all", label: "All offices" }, ...data.offices.map((o) => ({ value: o.id, label: o.name }))]} />
          <input
            className="h-9 rounded-full border border-border bg-surface px-3 text-sm"
            type="date"
            aria-label="Expires"
            value={expires}
            onChange={(e) => setExpires(e.target.value)}
          />
          <input
            className="h-9 min-w-[220px] flex-1 rounded-full border border-border bg-surface px-3 text-sm"
            placeholder="Reason (recorded on every deal it applies to)"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          <Btn onClick={submit} disabled={!mayAdd || !reason.trim()} title={mayAdd ? "" : `Needs ${right === "review.mandatory" ? "the make-mandatory right" : "the waive right"} ${officeId === "all" ? "in every office" : "in this office"}`}>
            Add
          </Btn>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          Only exemptible items are listed. They need the waive right; an office-mandatory item needs the make-mandatory right. "All offices" needs the right everywhere.
        </p>
      </Card>
    </div>
  );
}
