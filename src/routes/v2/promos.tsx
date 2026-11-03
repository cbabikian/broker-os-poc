import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { GalleryHorizontal, Plus } from "lucide-react";
import { FoundationShell } from "@/v2/components/foundation/FoundationShell";
import { Switch } from "@/components/ui/switch";
import {
  BrokerOSTag,
  Btn,
  Card,
  Chip,
  EmptyState,
  PageHeader,
  Select,
  Stat,
} from "@/v2/components/kit";
import {
  createPromo,
  setLonewolfPromos,
  setPromoPaused,
  setVendorPromos,
} from "@/v2/domain/actions";
import { shortDate } from "@/v2/domain/format";
import { brokerOSOn, can, coversOffice, ROLE_LABEL } from "@/v2/domain/permissions";
import { useActor, useData, useSession } from "@/v2/domain/store";
import type { Promo, PromoSource, RoleId } from "@/v2/domain/types";
import { SOURCE_LABEL } from "@/v2/features/home/SponsoredSlot";
import { TraceTag } from "@/v2/trace/TraceUI";

export const Route = createFileRoute("/v2/promos")({
  head: () => ({ meta: [{ title: "Home banners | Broker OS" }] }),
  component: PromosPage,
});

const ctr = (p: Promo) => (p.impressions ? (p.clicks / p.impressions) * 100 : 0);
const statusOf = (p: Promo, now: string) =>
  p.paused
    ? "Paused"
    : new Date(p.start) > new Date(now)
      ? "Scheduled"
      : new Date(p.end) < new Date(now)
        ? "Ended"
        : "Running";

function PromosPage() {
  const data = useData();
  const actor = useActor();
  const { client } = useSession();
  const [composing, setComposing] = useState(false);
  if (!brokerOSOn(data, client) || !can(actor, "promos.manage"))
    return (
      <FoundationShell>
        <PageHeader eyebrow="Broker OS" icon={GalleryHorizontal} title="Home banners" />
        <Card>
          <EmptyState title="Home banners are managed by the broker and office managers" />
        </Card>
      </FoundationShell>
    );

  const mine = data.promos.filter(
    (p) =>
      actor.role === "broker" ||
      p.source === "lonewolf" ||
      p.audience.officeIds === "all" ||
      p.audience.officeIds.some((o) => coversOffice(actor, o)),
  );
  const vendor = mine.filter((p) => p.source === "vendor");
  const imp = vendor.reduce((n, p) => n + p.impressions, 0);
  const clk = vendor.reduce((n, p) => n + p.clicks, 0);

  return (
    <FoundationShell>
      <PageHeader
        eyebrow="Broker OS"
        icon={GalleryHorizontal}
        title="Home banners"
        subtitle="One rotating banner at the top of agents' Home. Use it for brokerage news, or sell it to vendors. Every banner says who it's from, and anyone can hide one for a week."
        actions={
          <>
            <TraceTag id="home-banner" />
            <BrokerOSTag />
            <Btn onClick={() => setComposing((v) => !v)}>
              <Plus className="size-4" /> New banner
            </Btn>
          </>
        }
      />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="Running"
          value={mine.filter((p) => statusOf(p, data.now) === "Running").length}
        />
        <Stat label="Vendor impressions" value={imp.toLocaleString()} hint="what you can sell" />
        <Stat
          label="Vendor click-through"
          value={`${imp ? ((clk / imp) * 100).toFixed(1) : "0.0"}%`}
          hint={`${clk} clicks`}
        />
        <div className="surface-card space-y-2 px-4 py-3">
          <p className="text-xs font-medium text-muted-foreground">
            Opt-ins ({can(actor, "settings.manage") ? "your call" : "the broker decides"}; off for a
            new brokerage)
          </p>
          <label className="flex items-center gap-2 text-sm">
            <span className="flex-1">Sell the slot to vendors</span>
            <Switch
              checked={data.settings.vendorPromos}
              disabled={!can(actor, "settings.manage")}
              onCheckedChange={setVendorPromos}
              aria-label="Allow vendor banners"
            />
          </label>
          <label className="flex items-center gap-2 text-sm">
            <span className="flex-1">Lone Wolf offers</span>
            <Switch
              checked={data.settings.lonewolfPromos}
              disabled={!can(actor, "settings.manage")}
              onCheckedChange={setLonewolfPromos}
              aria-label="Allow Lone Wolf offers"
            />
          </label>
        </div>
      </div>

      {composing && <Compose onDone={() => setComposing(false)} />}

      <Card pad={false}>
        <table className="w-full text-sm">
          <thead className="border-b border-border text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-4 py-2.5">Banner</th>
              <th className="px-4 py-2.5">Who sees it</th>
              <th className="px-4 py-2.5">Dates</th>
              <th className="px-4 py-2.5">Impressions</th>
              <th className="px-4 py-2.5">Clicks</th>
              <th className="px-4 py-2.5">CTR</th>
              <th className="px-4 py-2.5">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {mine.map((p) => {
              const status = statusOf(p, data.now);
              const off = p.source === "lonewolf" && !data.settings.lonewolfPromos;
              return (
                <tr key={p.id} className={off ? "opacity-50" : ""}>
                  <td className="px-4 py-2.5">
                    <p className="font-medium">{p.title}</p>
                    <p className="text-xs text-muted-foreground">
                      <Chip>
                        {SOURCE_LABEL[p.source]}
                        {p.sponsor ? ` · ${p.sponsor}` : ""}
                      </Chip>
                    </p>
                  </td>
                  <td className="px-4 py-2.5 text-xs text-muted-foreground">
                    {p.audience.officeIds === "all"
                      ? "All offices"
                      : p.audience.officeIds
                          .map((o) => data.offices.find((x) => x.id === o)?.name)
                          .join(", ")}
                    {" · "}
                    {p.audience.roles === "all"
                      ? "Everyone"
                      : p.audience.roles.map((r) => ROLE_LABEL[r]).join(", ")}
                  </td>
                  <td className="px-4 py-2.5 text-xs text-muted-foreground">
                    {shortDate(p.start)} – {shortDate(p.end)}
                  </td>
                  <td className="px-4 py-2.5 tabular-nums">{p.impressions.toLocaleString()}</td>
                  <td className="px-4 py-2.5 tabular-nums">{p.clicks}</td>
                  <td className="px-4 py-2.5 tabular-nums">{ctr(p).toFixed(1)}%</td>
                  <td className="px-4 py-2.5">
                    {p.source === "lonewolf" ? (
                      <Chip tone={off ? "muted" : "brand"}>{off ? "Off" : status}</Chip>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setPromoPaused(p.id, !p.paused)}
                        className="rounded-full border border-border px-2.5 py-0.5 text-xs hover:bg-secondary"
                        title={p.paused ? "Resume" : "Pause"}
                      >
                        {status}
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>
      <p className="mt-3 text-xs text-muted-foreground">
        Workspace has this today (banner campaigns with dates and click metrics). Impressions count
        once per agent per day; staff views don't count. In production that counting happens on the
        server, not in the browser. Billing vendors for the space stays outside Lone Wolf. Shown to
        active agents only, last on their Home. Figures are demo data.
      </p>
    </FoundationShell>
  );
}

function Compose({ onDone }: { onDone: () => void }) {
  const data = useData();
  const actor = useActor();
  const offices = data.offices.filter((o) => coversOffice(actor, o.id));
  const [source, setSource] = useState<Exclude<PromoSource, "lonewolf">>("vendor");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [cta, setCta] = useState("Learn more");
  const [sponsor, setSponsor] = useState("");
  const [office, setOffice] = useState(actor.role === "broker" ? "all" : actor.officeId);
  const [role, setRole] = useState<"all" | RoleId>("agent");
  const [days, setDays] = useState("30");
  const ok = title.trim() && body.trim() && (source !== "vendor" || sponsor.trim());
  const field = "h-9 rounded-full border border-border bg-surface px-3 text-sm";
  return (
    <Card className="mb-4" title="New banner">
      <div className="grid gap-3 md:grid-cols-2">
        <input
          className={field}
          placeholder="Headline"
          aria-label="Headline"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <input
          className={field}
          placeholder="One line of detail"
          aria-label="Detail"
          value={body}
          onChange={(e) => setBody(e.target.value)}
        />
        <input
          className={field}
          placeholder="Button text"
          aria-label="Button text"
          value={cta}
          onChange={(e) => setCta(e.target.value)}
        />
        {source === "vendor" && (
          <input
            className={field}
            placeholder="Vendor name (shown on the banner)"
            aria-label="Vendor"
            value={sponsor}
            onChange={(e) => setSponsor(e.target.value)}
          />
        )}
        <div className="flex flex-wrap items-center gap-2 md:col-span-2">
          <Select
            label="From"
            value={source}
            onChange={setSource}
            options={[
              { value: "vendor", label: "A vendor (sponsored)" },
              { value: "brokerage", label: "The brokerage" },
            ]}
          />
          <Select
            label="Office"
            value={office}
            onChange={setOffice}
            options={[
              ...(actor.role === "broker" ? [{ value: "all", label: "All offices" }] : []),
              ...offices.map((o) => ({ value: o.id, label: o.name })),
            ]}
          />
          <Select
            label="Role"
            value={role}
            onChange={setRole}
            options={[
              { value: "agent", label: "Agents" },
              { value: "all", label: "Everyone" },
            ]}
          />
          <Select
            label="Runs for"
            value={days}
            onChange={setDays}
            options={["7", "14", "30", "90"].map((d) => ({ value: d, label: `${d} days` }))}
          />
          <div className="ml-auto flex gap-2">
            <Btn variant="ghost" onClick={onDone}>
              Cancel
            </Btn>
            <Btn
              disabled={!ok}
              onClick={() => {
                const end = new Date(data.now);
                end.setDate(end.getDate() + Number(days));
                createPromo({
                  source,
                  title: title.trim(),
                  body: body.trim(),
                  cta: cta.trim() || "Learn more",
                  ...(source === "vendor" ? { sponsor: sponsor.trim() } : {}),
                  audience: {
                    officeIds: office === "all" ? "all" : [office],
                    roles: role === "all" ? "all" : [role],
                  },
                  start: data.now,
                  end: end.toISOString(),
                });
                onDone();
              }}
            >
              Publish banner
            </Btn>
          </div>
        </div>
      </div>
    </Card>
  );
}
