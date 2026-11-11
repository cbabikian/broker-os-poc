import { startFlags } from "@/domain/story";
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Lock, StickyNote } from "lucide-react";
import { Btn, Card, Chip, PersonChip, Stat } from "@/components/kit";
import { addHrNote, recordLicenseRenewal } from "@/domain/actions";
import { daysFrom, officeOf, personOf, shortDate } from "@/domain/format";
import { can, canIn, ROLE_LABEL } from "@/domain/permissions";
import { useActor, useData } from "@/domain/store";
import type { Person } from "@/domain/types";
import { TraceTag } from "@/trace/TraceUI";

/**
 * Associates (Melissa WS @40:48–49:53): who we have where, who's gone quiet, whose licence is due,
 * listings on the MLS with no file, where agents come from and go. Workspace support: people
 * management is 43% of Workspace cases (Jul–Sep 2026).
 */
export function AssociatesReport() {
  const data = useData();
  const actor = useActor();
  const [open, setOpen] = useState<string | null>(null);
  const people = data.people.filter((p) => !p.inactive && canIn(actor, "reports.view", p.officeId));
  const agents = people.filter((p) => p.role === "agent" && !p.title.includes("onboarding"));
  const quiet = agents.filter((p) => (daysFrom(data.now, p.lastLogin) ?? 0) <= -30);
  const lic = agents
    .map((p) => ({ p, d: daysFrom(data.now, p.licenseExpires) }))
    .filter((x) => x.d != null && x.d <= 90)
    .sort((a, b) => a.d! - b.d!);
  // Phase 7: the M12 "listing with no file" count now reads the brokerage's start-the-file rule (48 h by default,
  // listings and purchases) instead of a fixed 72 h on listings.
  const noFile = startFlags(data).filter((f) => canIn(actor, "reports.view", f.agent?.officeId ?? ""));
  const gone = data.offboardings;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="Associates"
          value={people.length}
          hint={`${agents.length} agents · ${people.length - agents.length} staff`}
        />
        <Stat
          label="No sign-in for 30 days"
          value={quiet.length}
          tone={quiet.length ? "warn" : "default"}
        />
        <Stat
          label="Licences due in 90 days"
          value={lic.length}
          hint={`${lic.filter((x) => x.d! < 0).length} expired`}
          tone={lic.some((x) => x.d! < 0) ? "urgent" : "default"}
        />
        <Stat
          label="Files not started"
          value={noFile.length}
          hint={`past the ${data.settings.startDeadlineHours ?? 48} h start-the-file rule`}
          tone={noFile.length ? "warn" : "default"}
        />
      </div>

      <Card title="By office" action={<TraceTag id="associate-reports" />} pad={false}>
        <table className="w-full text-sm">
          <thead className="border-b border-border text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-4 py-2">Office</th>
              <th className="px-4 py-2">Agents</th>
              <th className="px-4 py-2">Staff</th>
              <th className="px-4 py-2">Quiet 30 days</th>
              <th className="px-4 py-2">Training hours (12 mo)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {data.offices.map((o) => {
              const here = people.filter((p) => p.officeId === o.id);
              if (!here.length) return null;
              const a = here.filter((p) => p.role === "agent");
              return (
                <tr key={o.id}>
                  <td className="px-4 py-2 font-medium">{o.name}</td>
                  <td className="px-4 py-2 tabular-nums">{a.length}</td>
                  <td className="px-4 py-2 tabular-nums">{here.length - a.length}</td>
                  <td className="px-4 py-2 tabular-nums">
                    {quiet.filter((p) => p.officeId === o.id).length}
                  </td>
                  <td className="px-4 py-2 tabular-nums">
                    {a.reduce((n, p) => n + (p.training ?? []).reduce((h, t) => h + t.hours, 0), 0)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card
          title="Haven't signed in for 30 days"
          action={<Chip tone="muted">Retention calls</Chip>}
        >
          <ul className="space-y-1.5 text-sm">
            {quiet.map((p) => (
              <li key={p.id} className="flex items-center gap-2">
                <button
                  type="button"
                  className="min-w-0 flex-1 text-left"
                  onClick={() => setOpen(p.id)}
                >
                  <PersonChip person={p} sub={officeOf(data, p.officeId)?.name} />
                </button>
                <span className="text-xs text-muted-foreground">last {shortDate(p.lastLogin)}</span>
              </li>
            ))}
          </ul>
        </Card>
        <Card title="Licences" action={<Chip tone="muted">Expired licences can't submit</Chip>}>
          <ul className="space-y-1.5 text-sm">
            {lic.map(({ p, d }) => (
              <li key={p.id} className="flex items-center gap-2">
                <button
                  type="button"
                  className="min-w-0 flex-1 text-left"
                  onClick={() => setOpen(p.id)}
                >
                  <PersonChip person={p} sub={officeOf(data, p.officeId)?.name} />
                </button>
                {can(actor, "hr.notes") && canIn(actor, "hr.notes", p.officeId) && (
                  <Btn
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      recordLicenseRenewal(
                        p.id,
                        new Date(new Date(data.now).getTime() + 2 * 365 * 86_400_000).toISOString(),
                      )
                    }
                  >
                    Record renewal
                  </Btn>
                )}
                <Chip tone={d! < 0 ? "urgent" : d! <= 30 ? "warn" : "muted"}>
                  {d! < 0 ? `Expired ${shortDate(p.licenseExpires)}` : `${d} days`}
                </Chip>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[11px] text-muted-foreground">
            Agents get reminders at 90, 30 and 7 days (email not built). Licence data would come
            from the Roster Service / state lookup; mocked here.
          </p>
        </Card>
        <Card title="On the MLS, no file at Summit" action={<TraceTag id="associate-reports" />}>
          <ul className="space-y-1.5 text-sm">
            {noFile.map(({ listing: l }) => (
              <li key={l.mlsId} className="flex items-center gap-2">
                <span className="min-w-0 flex-1">
                  {l.address}
                  <span className="block text-xs text-muted-foreground">
                    {l.mlsId} · {personOf(data, l.agentId)?.name} · listed {shortDate(l.listedAt)}
                  </span>
                </span>
                <Chip tone="warn">No listing file</Chip>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[11px] text-muted-foreground">
            Compares the MLS feed with listing files after 72 hours. The feed is mocked; Lone Wolf
            has MLS connections (TransactionDesk, zipForms MLS-Connect) to reuse.
          </p>
        </Card>
        <Card title="Joined and left">
          <ul className="space-y-1.5 text-sm">
            {data.recruits.map((r) => (
              <li key={r.id} className="flex items-center gap-2">
                <span className="min-w-0 flex-1">
                  {r.name}
                  <span className="block text-xs text-muted-foreground">
                    from {r.previousBrokerage ?? "new licensee"}
                  </span>
                </span>
                <Chip
                  tone={r.status === "active" ? "ok" : r.status === "withdrawn" ? "muted" : "info"}
                >
                  {r.status === "active"
                    ? "Joined"
                    : r.status === "withdrawn"
                      ? "Withdrew"
                      : "Onboarding"}
                </Chip>
              </li>
            ))}
            {gone.map((o) => (
              <li key={o.id} className="flex items-center gap-2">
                <span className="min-w-0 flex-1">
                  {personOf(data, o.personId)?.name}
                  <span className="block text-xs text-muted-foreground">
                    {o.reason}
                    {o.destination ? ` · to ${o.destination}` : ""}
                  </span>
                </span>
                <Chip tone="muted">{o.status === "done" ? "Left" : "Leaving"}</Chip>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <Card title="Everyone" pad={false}>
        <ul className="divide-y divide-border">
          {people.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => setOpen(open === p.id ? null : p.id)}
                className="flex w-full items-center gap-3 px-4 py-2 text-left text-sm hover:bg-secondary/40"
              >
                <PersonChip
                  person={p}
                  sub={`${ROLE_LABEL[p.role]} · ${officeOf(data, p.officeId)?.name}`}
                />
                <span className="ml-auto text-xs text-muted-foreground">
                  {p.lastLogin ? `signed in ${shortDate(p.lastLogin)}` : ""}
                </span>
              </button>
              {open === p.id && <Profile p={p} />}
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

/** Profile drawer: training record (M13) and HR notes (M10). */
function Profile({ p }: { p: Person }) {
  const data = useData();
  const actor = useActor();
  const [text, setText] = useState("");
  const [shared, setShared] = useState(false);
  const hr = can(actor, "hr.notes") && canIn(actor, "hr.notes", p.officeId);
  return (
    <div className="grid gap-4 border-t border-border bg-secondary/30 px-4 py-3 md:grid-cols-2">
      <div>
        <p className="mb-1 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Training record <TraceTag id="training-record" />
        </p>
        {(p.training ?? []).length === 0 ? (
          <p className="text-xs text-muted-foreground">No training recorded.</p>
        ) : (
          <ul className="space-y-1 text-sm">
            {p.training!.map((t) => (
              <li key={t.id} className="flex items-center gap-2">
                <span className="min-w-0 flex-1">{t.title}</span>
                <span className="text-xs text-muted-foreground">
                  {t.hours} h · {shortDate(t.completedAt)}
                </span>
                {t.verifiedBy && <Chip tone="ok">Verified</Chip>}
              </li>
            ))}
          </ul>
        )}
        <p className="mt-1 text-[11px] text-muted-foreground">
          Onboarding courses and brokerage events land here; vendor training feeds are not built.
        </p>
      </div>
      <div>
        <p className="mb-1 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          HR notes <TraceTag id="hr-notes" />
        </p>
        {!hr ? (
          <p className="flex items-center gap-1 text-xs text-muted-foreground">
            <Lock className="size-3" /> Broker and office managers only.
          </p>
        ) : (
          <>
            <ul className="space-y-1.5 text-sm">
              {(p.hrNotes ?? []).map((n) => (
                <li key={n.id} className="rounded-lg bg-surface px-2 py-1.5">
                  <span className="text-xs text-muted-foreground">
                    {personOf(data, n.by)?.name} · {shortDate(n.at)} ·{" "}
                    {n.shared ? "shared with the agent" : "private"}
                  </span>
                  <p>{n.text}</p>
                </li>
              ))}
            </ul>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <input
                value={text}
                onChange={(e) => setText(e.target.value)}
                aria-label="New HR note"
                placeholder="Add a note"
                className="h-8 min-w-0 flex-1 rounded-full border border-border bg-surface px-3 text-xs"
              />
              <label className="flex items-center gap-1 text-xs">
                <input
                  type="checkbox"
                  checked={shared}
                  onChange={(e) => setShared(e.target.checked)}
                />
                Share with agent
              </label>
              <Btn
                size="sm"
                variant="outline"
                disabled={!text.trim()}
                onClick={() => {
                  addHrNote(p.id, text, shared);
                  setText("");
                }}
              >
                <StickyNote className="size-3" /> Save
              </Btn>
            </div>
          </>
        )}
        {p.role === "agent" && (
          <Link
            to="/transactions"
            className="mt-2 inline-block text-xs font-medium text-primary hover:underline"
          >
            Their transactions
          </Link>
        )}
      </div>
    </div>
  );
}
