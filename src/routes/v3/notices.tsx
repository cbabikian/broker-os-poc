import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { CheckCircle2, Megaphone, Plus } from "lucide-react";
import { FoundationShell } from "@/v3/components/foundation/FoundationShell";
import {
  BrokerOSTag,
  Btn,
  Card,
  Chip,
  EmptyState,
  PageHeader,
  PersonChip,
  Segmented,
} from "@/v3/components/kit";
import { ackNotice, sendNotice } from "@/v3/domain/actions";
import { dateTime, personOf } from "@/v3/domain/format";
import { brokerOSOn, can, ROLE_LABEL } from "@/v3/domain/permissions";
import { useActor, useData, useSession } from "@/v3/domain/store";
import { audienceOf } from "@/v3/domain/queue";
import type { Notice, RoleId } from "@/v3/domain/types";
import { cn } from "@/lib/utils";
import { TraceTag } from "@/v3/trace/TraceUI";

export const Route = createFileRoute("/v3/notices")({
  validateSearch: (s: Record<string, unknown>): { compose?: string } =>
    s["compose"] ? { compose: String(s["compose"]) } : {},
  head: () => ({ meta: [{ title: "Notices | Broker OS" }] }),
  component: NoticesPage,
});

function NoticesPage() {
  const data = useData();
  const actor = useActor();
  const { client } = useSession();
  const search = Route.useSearch();
  const [composing, setComposing] = useState(Boolean(search.compose));
  const [view, setView] = useState<"received" | "sent">("received");
  const sender = can(actor, "notices.send");

  if (!brokerOSOn(data, client))
    return (
      <FoundationShell>
        <PageHeader eyebrow="Broker OS" icon={Megaphone} title="Notices" />
        <Card>
          <EmptyState title="Notices come with Broker OS" />
        </Card>
      </FoundationShell>
    );

  const received = data.notices.filter((n) => audienceOf(data, n).some((p) => p.id === actor.id));
  const sent = data.notices.filter(
    (n) => n.fromId === actor.id || (sender && actor.role === "broker"),
  );
  const list = view === "received" ? received : sent;

  return (
    <FoundationShell>
      <PageHeader
        eyebrow="Broker OS"
        icon={Megaphone}
        title="Notices"
        subtitle="Targeted by office and role, with acknowledgement tracking — so nobody assumes a notice was read because it was sent."
        actions={
          <>
            <TraceTag id="notices" />
            <BrokerOSTag />
            {sender && (
              <Btn onClick={() => setComposing((v) => !v)}>
                <Plus className="size-4" /> New notice
              </Btn>
            )}
          </>
        }
      />
      {sender && (
        <div className="mb-4">
          <Segmented
            value={view}
            onChange={setView}
            options={[
              { value: "received", label: "Received", count: received.length },
              { value: "sent", label: "Sent", count: sent.length },
            ]}
          />
        </div>
      )}
      {composing && <Compose onDone={() => setComposing(false)} />}
      <div className="space-y-3">
        {list.map((n) => {
          const audience = audienceOf(data, n);
          const acked = audience.filter((p) => n.acks[p.id]).length;
          const mineAcked = Boolean(n.acks[actor.id]);
          return (
            <Card key={n.id}>
              <div className="flex flex-wrap items-start gap-3">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{n.title}</p>
                  <p className="mt-0.5 text-sm text-muted-foreground">{n.body}</p>
                  <p className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <PersonChip person={personOf(data, n.fromId)} />
                    <span>· {dateTime(n.sentAt)}</span>
                    <span>
                      ·{" "}
                      {n.audience.officeIds === "all"
                        ? "All offices"
                        : n.audience.officeIds
                            .map((o) => data.offices.find((x) => x.id === o)?.name)
                            .join(", ")}{" "}
                      ·{" "}
                      {n.audience.roles === "all"
                        ? "Everyone"
                        : n.audience.roles.map((r) => ROLE_LABEL[r]).join(", ")}
                    </span>
                  </p>
                </div>
                <div className="w-56 shrink-0">
                  {n.requireAck ? (
                    view === "sent" ? (
                      <>
                        <p className="text-xs text-muted-foreground">
                          {acked} of {audience.length} acknowledged
                        </p>
                        <div className="mt-1 h-2 overflow-hidden rounded-full bg-secondary">
                          <div
                            className="h-full bg-ok"
                            style={{ width: `${(acked / Math.max(1, audience.length)) * 100}%` }}
                          />
                        </div>
                      </>
                    ) : mineAcked ? (
                      <Chip tone="ok">
                        <CheckCircle2 className="size-3" /> Acknowledged
                      </Chip>
                    ) : (
                      <Btn size="sm" onClick={() => ackNotice(n.id)}>
                        Acknowledge
                      </Btn>
                    )
                  ) : (
                    <Chip>FYI</Chip>
                  )}
                </div>
              </div>
            </Card>
          );
        })}
      </div>
    </FoundationShell>
  );
}

function Compose({ onDone }: { onDone: () => void }) {
  const data = useData();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [offices, setOffices] = useState<string[]>([]);
  const [roles, setRoles] = useState<RoleId[]>([]);
  const [ack, setAck] = useState(true);
  const draft: Notice = {
    id: "draft",
    title,
    body,
    fromId: "",
    sentAt: "",
    audience: { officeIds: offices.length ? offices : "all", roles: roles.length ? roles : "all" },
    requireAck: ack,
    acks: {},
  };
  const reach = audienceOf(data, draft).length;
  const toggle = <T,>(arr: T[], v: T) =>
    arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v];
  return (
    <Card className="mb-4" title="New notice">
      <div className="space-y-3">
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Title"
          className="h-9 w-full rounded-full border border-border bg-surface px-3 text-sm"
        />
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Message"
          rows={3}
          className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm"
        />
        <div className="flex flex-wrap items-center gap-1.5 text-sm">
          <span className="mr-1 text-xs text-muted-foreground">Offices</span>
          {data.offices.map((o) => (
            <button
              key={o.id}
              type="button"
              onClick={() => setOffices(toggle(offices, o.id))}
              className={pill(offices.includes(o.id))}
            >
              {o.name}
            </button>
          ))}
          <span className="ml-3 mr-1 text-xs text-muted-foreground">Roles</span>
          {(["agent", "tc", "reviewer", "office_manager"] as RoleId[]).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRoles(toggle(roles, r))}
              className={pill(roles.includes(r))}
            >
              {ROLE_LABEL[r]}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={ack}
              onChange={(e) => setAck(e.target.checked)}
              className="size-4"
            />{" "}
            Require acknowledgement
          </label>
          <span className="text-sm text-muted-foreground">Reaches {reach} people</span>
          <div className="ml-auto">
            <Btn
              disabled={!title.trim()}
              onClick={() => {
                sendNotice({
                  title: title.trim(),
                  body: body.trim(),
                  audience: draft.audience,
                  requireAck: ack,
                });
                onDone();
              }}
            >
              Send notice
            </Btn>
          </div>
        </div>
      </div>
    </Card>
  );
}
const pill = (on: boolean) =>
  cn(
    "rounded-full border px-2.5 py-1 text-xs",
    on ? "border-primary bg-accent text-accent-foreground" : "border-border text-muted-foreground",
  );
