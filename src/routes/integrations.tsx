/**
 * Phase 7: integrations page. Quick links and single sign-on tiles the brokerage manages (VRS p170-p172: about 20
 * quick links and three SSO tiles, "if it's not right in front of them, they will never use it"). The marketplace is
 * Later. Nothing connects: SSO is simulated and passes no sign-in. Edits are checked in the domain (settings.manage).
 */
import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ArrowDown, ArrowUp, KeyRound, Link2, Store, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { FoundationShell } from "@/components/foundation/FoundationShell";
import { BrokerOSTag, Btn, Card, Chip, PageHeader } from "@/components/kit";
import { addQuickLink, addSsoTile, moveQuickLink, removeQuickLink, removeSsoTile } from "@/domain/actions";
import { can } from "@/domain/permissions";
import { useActor, useData } from "@/domain/store";
import { TraceTag } from "@/trace/TraceUI";

export const Route = createFileRoute("/integrations")({
  head: () => ({ meta: [{ title: "Integrations | Broker OS" }] }),
  component: Integrations,
});

function Integrations() {
  const data = useData();
  const actor = useActor();
  const edit = can(actor, "settings.manage");
  const [label, setLabel] = useState("");
  const [url, setUrl] = useState("https://");
  const [kind, setKind] = useState<"link" | "sso">("link");
  const links = data.settings.quickLinks ?? [];
  const sso = data.settings.ssoTiles ?? [];
  const add = () => {
    const r = kind === "link" ? addQuickLink({ label, url, audience: "all" }) : addSsoTile({ label, url });
    if (r.ok) { setLabel(""); setUrl("https://"); toast.success("Added"); } else toast.error(r.error);
  };
  return (
    <FoundationShell>
      <PageHeader title="Integrations" subtitle="The tools your agents use, in front of them on Home. Quick links open a page; single sign-on tiles sign them in." actions={<><BrokerOSTag /><TraceTag id="integrations-page" /></>} />
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2" title={<span className="flex items-center gap-2"><KeyRound className="size-4" /> Single sign-on</span>} action={<Chip tone="muted">Simulated: no sign-in is passed</Chip>}>
          <ul className="divide-y divide-border" data-testid="sso-tiles">
            {sso.map((t) => (
              <li key={t.id} className="flex items-center gap-3 py-2 text-sm">
                <span className="flex-1 font-semibold">{t.label}</span><span className="text-xs text-muted-foreground">{t.url}</span>
                {edit && <button type="button" aria-label={`Remove ${t.label}`} onClick={() => removeSsoTile(t.id)}><Trash2 className="size-4 text-muted-foreground" /></button>}
              </li>
            ))}
            {!sso.length && <li className="py-2 text-sm text-muted-foreground">None yet.</li>}
          </ul>
        </Card>
        <Card title={<span className="flex items-center gap-2"><Store className="size-4" /> Marketplace</span>} action={<Chip tone="muted">Later</Chip>}>
          <p className="text-sm text-muted-foreground">Partner apps you switch on for the brokerage. Not part of this prototype.</p>
        </Card>
        <Card className="lg:col-span-2" title={<span className="flex items-center gap-2"><Link2 className="size-4" /> Quick links ({links.length})</span>}>
          <ul className="divide-y divide-border" data-testid="quick-links">
            {links.map((l, i) => (
              <li key={l.id} className="flex items-center gap-3 py-2 text-sm">
                <span className="flex-1">{l.label}{l.audience === "staff" && <Chip tone="muted">Staff only</Chip>}</span>
                {edit && (
                  <span className="flex items-center gap-1">
                    <button type="button" aria-label="Move up" disabled={i === 0} onClick={() => moveQuickLink(l.id, -1)}><ArrowUp className="size-4" /></button>
                    <button type="button" aria-label="Move down" disabled={i === links.length - 1} onClick={() => moveQuickLink(l.id, 1)}><ArrowDown className="size-4" /></button>
                    <button type="button" aria-label={`Remove ${l.label}`} onClick={() => removeQuickLink(l.id)}><Trash2 className="size-4 text-muted-foreground" /></button>
                  </span>
                )}
              </li>
            ))}
            {!links.length && <li className="py-2 text-sm text-muted-foreground">None yet.</li>}
          </ul>
        </Card>
        <Card title="Add">
          {edit ? (
            <div className="space-y-2 text-sm">
              <select aria-label="Kind" value={kind} onChange={(e) => setKind(e.target.value as "link" | "sso")} className="w-full rounded-lg border border-border bg-surface px-2 py-1.5">
                <option value="link">Quick link</option><option value="sso">Single sign-on tile</option>
              </select>
              <input aria-label="Name" placeholder="Name" value={label} onChange={(e) => setLabel(e.target.value)} className="w-full rounded-lg border border-border bg-surface px-2 py-1.5" />
              <input aria-label="Link" value={url} onChange={(e) => setUrl(e.target.value)} className="w-full rounded-lg border border-border bg-surface px-2 py-1.5" />
              <Btn onClick={add}>Add</Btn>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Only the managing broker changes the brokerage's links.</p>
          )}
        </Card>
      </div>
    </FoundationShell>
  );
}
