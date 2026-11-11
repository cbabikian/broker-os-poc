/**
 * Phase 6 (edition-access, upgrade-broker-os): a member-benefit brokerage moves to Broker OS. Shown to the brokerage's
 * own broker, before and after, person by person. The rule (D15, critic P12): one Lone Wolf Account per person before
 * and after; an account onboarding made early on the same sign-in is matched, never duplicated; a different account on
 * the same email is a question for the broker, not a guess. Association membership and member benefits stay (P10).
 */
import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, CheckCircle2, Rocket } from "lucide-react";
import { toast } from "sonner";
import { FoundationShell } from "@/components/foundation/FoundationShell";
import { Btn, Card, Chip, EmptyState, PageHeader, Segmented, type Tone } from "@/components/kit";
import { actAsMemberBroker, resolveUpgradeConflict, runUpgrade, setActor } from "@/domain/actions";
import * as X from "@/domain/access";
import { useData, useSession } from "@/domain/store";
import { TraceTag } from "@/trace/TraceUI";

export const Route = createFileRoute("/upgrade")({
  head: () => ({ meta: [{ title: "Upgrade to Broker OS" }] }),
  component: UpgradePage,
});

const ACCOUNT: Record<string, { label: string; tone: Tone }> = {
  kept: { label: "Same account", tone: "ok" },
  matched: { label: "Matched, not duplicated", tone: "info" },
  conflict: { label: "Needs the broker", tone: "urgent" },
  none: { label: "No account yet", tone: "muted" },
};

function UpgradePage() {
  const data = useData();
  const session = useSession();
  const a = data.access;
  const benefit = (a?.clients ?? []).filter(
    (c) => c.benefitOf && (c.edition === "edition" || c.edition === "lite"),
  );
  const [from, setFrom] = useState(benefit[0]?.id ?? "");
  if (!a || !from)
    return (
      <FoundationShell>
        <EmptyState title="Upgrade" body="Nothing to upgrade in this demo data." />
      </FoundationShell>
    );
  const c = X.clientById(data, from)!;
  const assoc = X.clientById(data, c.benefitOf);
  const pv = X.previewUpgrade(data, from)!;
  const broker = a.memberUsers.find(
    (m) =>
      m.clientId === (pv.done ? pv.to.id : from) && m.role === "broker" && m.status === "active",
  );
  // Critic X3: only the brokerage's own broker, signed in with their own account, answers conflicts and runs it.
  const signedIn = Boolean(broker?.lwaId && data.lwa?.session?.lwaId === broker.lwaId);
  const run = a.upgrades.find((u) => u.from === from);
  return (
    <FoundationShell wide>
      <PageHeader
        eyebrow={
          signedIn && broker
            ? `Signed in as ${broker.firstName} ${broker.lastName}, broker at ${c.name}`
            : `${c.name} · preview`
        }
        icon={Rocket}
        title="Upgrade to Broker OS"
        subtitle={`${c.name} has ${X.EDITION_LABEL[c.edition]} as a member benefit of ${assoc?.name ?? "its association"}. Broker OS adds full Transact for everyone and lets the brokerage run its own people, roles, products, offices and teams.`}
        actions={<TraceTag id="upgrade-broker-os" />}
      />
      <div className="mb-4">
        <Segmented
          value={from}
          onChange={setFrom}
          options={benefit.map((b) => ({
            value: b.id,
            label: `${b.name} · ${X.EDITION_LABEL[b.edition]}`,
          }))}
        />
      </div>
      <div className="mb-4 grid gap-3 md:grid-cols-[1fr_auto_1fr]">
        <Card
          title={
            <span className="flex items-center gap-2">
              Today <TraceTag id="edition-access" />
            </span>
          }
        >
          <p className="font-semibold">{X.EDITION_LABEL[c.edition]}</p>
          <p className="text-sm text-muted-foreground">{X.EDITION_GIVES[c.edition]}</p>
          <p className="mt-2 text-xs text-muted-foreground">
            If an agent changes office:{" "}
            {c.edition === "lite"
              ? "they keep their files and the office gets archive copies."
              : "the files stay with the office and the agent gets archive copies."}
          </p>
        </Card>
        <ArrowRight className="hidden size-6 self-center text-muted-foreground md:block" />
        <Card title="With Broker OS">
          <p className="font-semibold">{X.EDITION_LABEL.pro}</p>
          <p className="text-sm text-muted-foreground">{X.EDITION_GIVES.pro}</p>
          <p className="mt-2 text-xs text-muted-foreground">
            Membership in {assoc?.name} and its member benefits stay. Only the brokerage's own setup
            moves.
          </p>
        </Card>
      </div>
      {run ? (
        <Card
          title={
            <span className="flex items-center gap-2 text-ok">
              <CheckCircle2 className="size-4" /> Upgraded on {run.at.slice(0, 10)}
            </span>
          }
        >
          <p className="text-sm">
            {run.people} people, {run.transactions} transactions. Lone Wolf Accounts before:{" "}
            {run.accountsBefore}, after: {run.accountsAfter}. {run.matched} account
            {run.matched === 1 ? "" : "s"} set up early by onboarding matched instead of duplicated.
          </p>
        </Card>
      ) : (
        <Card
          pad={false}
          title={`What happens to each of the ${pv.rows.length} people`}
          action={
            !signedIn ? (
              <Btn
                variant="outline"
                onClick={() =>
                  say(
                    actAsMemberBroker(from),
                    `Signed in as ${broker?.firstName ?? "the broker"} (prototype). Switch persona to come back to Summit.`,
                  )
                }
              >
                Continue as {broker ? `${broker.firstName} ${broker.lastName}` : "the broker"}
              </Btn>
            ) : (
              <Btn
                disabled={pv.blockers.length > 0}
                title={pv.blockers.join(" ")}
                onClick={() => {
                  const r = runUpgrade(from);
                  if (!r.ok) return void toast.error(r.error);
                  toast.success(
                    `${c.name} is on Broker OS. Nobody has a new account or a new password.`,
                  );
                }}
              >
                <Rocket className="size-4" /> Upgrade {c.name}
              </Btn>
            )
          }
        >
          {pv.blockers.length > 0 && (
            <p className="border-b border-border bg-urgent-soft px-5 py-2 text-sm text-urgent">
              {pv.blockers.join(" ")}
            </p>
          )}
          <ul className="divide-y divide-border">
            {pv.rows.map((r) => (
              <li
                key={r.user.id}
                className="grid gap-2 px-5 py-3 text-sm md:grid-cols-[180px_1fr_auto]"
              >
                <span className="font-medium">
                  {r.user.firstName} {r.user.lastName}
                  <span className="block text-xs font-normal text-muted-foreground">
                    {r.user.email}
                  </span>
                </span>
                <span className="text-xs">
                  <span className="text-muted-foreground">{r.before}</span>
                  <span className="block">→ {r.after}</span>
                  {r.note && <span className="block text-muted-foreground">{r.note}</span>}
                </span>
                <span className="flex flex-col items-end gap-1.5">
                  <Chip tone={ACCOUNT[r.account]!.tone}>{ACCOUNT[r.account]!.label}</Chip>
                  {r.account === "conflict" && signedIn && (
                    <span className="flex gap-1">
                      <Btn
                        size="sm"
                        onClick={() =>
                          say(
                            resolveUpgradeConflict(from, r.user.id, "their-account"),
                            `${r.user.firstName} keeps the account they already use`,
                          )
                        }
                      >
                        Same person: keep their account
                      </Btn>
                      <Btn
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          say(
                            resolveUpgradeConflict(from, r.user.id, "different-people"),
                            "Kept apart",
                          )
                        }
                      >
                        Different people
                      </Btn>
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ul>
          <p className="border-t border-border px-5 py-2 text-xs text-muted-foreground">
            {pv.offices} offices and {pv.transactions} transactions come along unchanged. Lone Wolf
            Accounts today: {pv.accountsNow}; after the upgrade: the same number.
          </p>
        </Card>
      )}
      {signedIn && (
        <div className="mt-4">
          <Btn variant="outline" onClick={() => setActor(session.actorId)}>
            Back to Summit Realty Group as {data.people.find((p) => p.id === session.actorId)?.name}
          </Btn>
        </div>
      )}
      <p className="mt-4 text-xs text-muted-foreground">
        Summit Realty Group is already on Broker OS: see its people in{" "}
        <Link to="/users" search={{}} className="underline">
          Users
        </Link>
        .
      </p>
    </FoundationShell>
  );
}
const say = (r: { ok: boolean; error?: string }, done: string) =>
  r.ok ? toast.success(done) : toast.error(r.error ?? "Refused");
