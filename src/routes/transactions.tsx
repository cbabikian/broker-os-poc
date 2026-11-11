import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { setClient } from "@/domain/actions";
import { CLIENT_NAME } from "@/domain/lwa";
import { TraceTag } from "@/trace/TraceUI";
import { ArrowLeftRight, Search } from "lucide-react";
import { FoundationShell } from "@/components/foundation/FoundationShell";
import {
  Card,
  Chip,
  DealLink,
  EmptyState,
  FundingChip,
  LaneChip,
  PageHeader,
  PersonChip,
  Select,
} from "@/components/kit";
import { officeOf, personOf, relDay, txKind } from "@/domain/format";
import { brokerOSOn, can, visibleTransactions } from "@/domain/permissions";
import { scopeOf } from "@/domain/permissions";
import { summitUser, supportedAgents } from "@/domain/access";
import { MyArchiveCopies } from "@/components/access/AccessAdmin";
import { StartTransaction } from "@/features/story/TxStory";
import { computeRequirements, PHASE_LABEL, requirementSummary } from "@/domain/requirements";
import { useActor, useData, useSession } from "@/domain/store";
import type { Phase } from "@/domain/types";

export const Route = createFileRoute("/transactions")({
  head: () => ({ meta: [{ title: "Transactions | Transact" }] }),
  component: TransactionsPage,
});

function TransactionsPage() {
  const data = useData();
  const actor = useActor();
  const { client } = useSession();
  const strict = brokerOSOn(data, client);
  const [q, setQ] = useState("");
  const [office, setOffice] = useState("all");
  const [phase, setPhase] = useState<Phase | "all" | "fell_through">("all");

  const rows = useMemo(() => {
    return visibleTransactions(data, actor, client)
      .filter((t) => office === "all" || t.officeId === office)
      .filter((t) =>
        phase === "all"
          ? true
          : phase === "fell_through"
            ? t.status === "fell_through"
            : t.phase === phase && t.status !== "fell_through",
      )
      .filter(
        (t) =>
          !q ||
          `${t.address} ${t.ref} ${t.parties.map((p) => p.name).join(" ")}`
            .toLowerCase()
            .includes(q.toLowerCase()),
      )
      .map((t) => ({
        t,
        s: requirementSummary(computeRequirements(t, data, strict && t.owner !== "personal")),
      }))
      .sort((a, b) => (a.t.closingDate ?? "9").localeCompare(b.t.closingDate ?? "9"));
  }, [data, actor, client, office, phase, q, strict]);

  const scope = scopeOf(actor);
  const supporting = supportedAgents(data, summitUser(data, actor.id)?.id).map(
    (x) => data.people.find((p) => p.id === x.personId)?.name ?? "",
  );
  const staff = client !== "personal" && can(actor, "tx.viewAll") && scope !== "own";
  // Phase 5 (client-view-all): say which client each deal belongs to, and never hide deals silently.
  const myPersonal = visibleTransactions(data, actor, "personal").length;
  const mySummit = visibleTransactions(data, actor, "brokerage").length;
  const showOwner = client === "all" && myPersonal > 0;
  const elsewhere = client === "brokerage" ? myPersonal : client === "personal" ? mySummit : 0;

  return (
    <FoundationShell wide>
      <PageHeader
        eyebrow="Transact"
        icon={ArrowLeftRight}
        title="Transactions"
        subtitle={
          client === "personal"
            ? "Deals your own (personal) client owns. Summit Realty Group can't see these."
            : staff
              ? scope === "offices"
                ? "Every deal in your offices."
                : "Every deal across Summit Realty Group's offices."
              : showOwner
                ? "Your deals, whichever client owns them."
                : supporting.length
                  ? `Your deals and the deals of ${supporting.join(", ")}, whom you support.`
                  : "Your deals."
        }
        actions={
          <>
            <Chip tone={strict ? "brand" : "muted"}>
              {strict ? "Broker OS compliance rules on" : "Light Transact"}
            </Chip>
            {client !== "personal" && <StartTransaction />}
          </>
        }
      />
      {client !== "personal" && <MyArchiveCopies />}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="relative w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Address, ref or client"
            className="h-9 w-full rounded-full border border-border bg-surface pl-9 pr-3 text-sm outline-none focus:ring-2 focus:ring-ring/30"
          />
        </div>
        {staff && (
          <Select
            label="Office"
            value={office}
            onChange={setOffice}
            options={[
              { value: "all", label: "All offices" },
              ...data.offices.map((o) => ({ value: o.id, label: o.name })),
            ]}
          />
        )}
        <Select
          label="Phase"
          value={phase}
          onChange={setPhase}
          options={[
            { value: "all", label: "All phases" },
            ...(["start", "contract", "pre_closing", "post_closing"] as Phase[]).map((p) => ({
              value: p,
              label: PHASE_LABEL[p],
            })),
            { value: "fell_through", label: "Fell through" },
          ]}
        />
        <span className="ml-auto text-sm text-muted-foreground">{rows.length} deals</span>
      </div>

      {elsewhere > 0 && (
        <div
          data-testid="elsewhere"
          className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-info/30 bg-info-soft/50 px-4 py-2.5 text-sm"
        >
          <span>
            Showing <b>{client === "brokerage" ? CLIENT_NAME : "Personal"}</b> only. {elsewhere}{" "}
            more of your {elsewhere === 1 ? "transaction is" : "transactions are"} in{" "}
            <b>{client === "brokerage" ? "Personal" : CLIENT_NAME}</b>. Nothing was moved or
            removed.
          </span>
          <button
            type="button"
            onClick={() => setClient("all")}
            className="font-semibold text-primary hover:underline"
          >
            View all
          </button>
          <TraceTag id="client-view-all" />
        </div>
      )}
      <Card pad={false}>
        {rows.length === 0 ? (
          <EmptyState title="No deals match" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-border text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5">Property</th>
                  {showOwner && <th className="px-4 py-2.5">Client</th>}
                  {staff && <th className="px-4 py-2.5">Agent</th>}
                  <th className="px-4 py-2.5">Phase</th>
                  <th className="px-4 py-2.5">Closing</th>
                  {strict && <th className="px-4 py-2.5">Required now</th>}
                  <th className="px-4 py-2.5">Review</th>
                  <th className="px-4 py-2.5">Payouts</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map(({ t, s }) => (
                  <tr key={t.id} className="hover:bg-secondary/40">
                    <td className="px-4 py-2.5">
                      <DealLink tx={t} />
                      <p className="text-xs text-muted-foreground">
                        {txKind(t)} · {t.ref}
                      </p>
                    </td>
                    {showOwner && (
                      <td className="px-4 py-2.5">
                        <Chip tone={t.owner === "personal" ? "info" : "muted"}>
                          {t.owner === "personal" ? "Personal" : "Summit"}
                        </Chip>
                      </td>
                    )}
                    {staff && (
                      <td className="px-4 py-2.5">
                        <PersonChip
                          person={personOf(data, t.agentId)}
                          sub={officeOf(data, t.officeId)?.name}
                        />
                      </td>
                    )}
                    <td className="px-4 py-2.5">
                      {t.status === "fell_through" ? (
                        <Chip tone="urgent">Fell through</Chip>
                      ) : (
                        <span>{PHASE_LABEL[t.phase]}</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-muted-foreground">
                      {t.closingDate ? relDay(data.now, t.closingDate) : "—"}
                    </td>
                    {strict && (
                      <td className="px-4 py-2.5">
                        {t.owner === "personal" ? (
                          <span className="text-xs text-muted-foreground">Light Transact</span>
                        ) : s.requiredNow > 0 ? (
                          <Chip tone="urgent">{s.requiredNow} missing</Chip>
                        ) : (
                          <Chip tone="ok">Complete</Chip>
                        )}
                      </td>
                    )}
                    {/* A personal deal has no brokerage review or funding (phase 5). */}
                    <td className="px-4 py-2.5">
                      {t.owner === "personal" ? (
                        <span className="text-xs text-muted-foreground">No brokerage review</span>
                      ) : (
                        <LaneChip lane={t.lane} />
                      )}
                    </td>
                    <td className="px-4 py-2.5">
                      {t.owner === "personal" ? (
                        <span className="text-muted-foreground">—</span>
                      ) : (
                        <FundingChip type={t.fundingType} />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </FoundationShell>
  );
}
