import { Check, Info, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

type Notice = {
  id: string;
  kind: "info" | "action";
  title: string;
  body: string;
  linkLabel?: string;
  linkToast?: string;
};

const notices: Notice[] = [
  {
    id: "policy-updates",
    kind: "info",
    title: "New Policy Updates",
    body: "Compensation policy updates effective Sept 1.",
    linkLabel: "Learn More →",
    linkToast: "This would open the compensation policy update.",
  },
  {
    id: "mls",
    kind: "info",
    title: "MLS System Maintenance This Weekend",
    body: "The MLS will be unavailable Saturday 10 PM–2 AM.",
    linkLabel: "Details",
    linkToast: "This would open the MLS maintenance notice.",
  },
  {
    id: "policy",
    kind: "action",
    title: "Agency Policy Acknowledgement",
    body: "Required for all agents by Sept 15.",
  },
  {
    id: "eo",
    kind: "action",
    title: "Updated E&O Insurance Disclosure",
    body: "Please review and acknowledge by Sept 15.",
  },
];

export function BrokerageCommunicationsCard({
  acknowledged,
  onAcknowledge,
}: {
  acknowledged: string[];
  onAcknowledge: (id: string) => void;
}) {
  return (
    <section className="surface-card px-5 py-4">
      <h2 className="text-base font-semibold tracking-tight">Brokerage Communications</h2>

      <div className="mt-3 flex flex-col gap-2">
        {notices.map((n) => {
          const isDone = acknowledged.includes(n.id);
          const isAction = n.kind === "action" && !isDone;
          return (
            <div
              key={n.id}
              className={`flex flex-wrap items-center gap-3 rounded-lg border px-3 py-2 ${
                isAction
                  ? "border-warn/40 border-l-[3px] border-l-warn bg-warn-soft/40"
                  : "border-border bg-card"
              }`}
            >
              <span
                className={`flex size-7 shrink-0 items-center justify-center rounded-lg ${
                  isDone
                    ? "bg-ok-soft text-ok"
                    : isAction
                      ? "bg-warn-soft text-warn"
                      : "bg-info-soft text-info"
                }`}
              >
                {isDone ? (
                  <Check className="size-3.5" />
                ) : isAction ? (
                  <ShieldAlert className="size-3.5" />
                ) : (
                  <Info className="size-3.5" />
                )}
              </span>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold leading-tight">{n.title}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      isDone
                        ? "bg-ok-soft text-ok"
                        : isAction
                          ? "bg-warn text-warn-foreground"
                          : "bg-info-soft text-info"
                    }`}
                  >
                    {isDone ? "✓ Acknowledged" : isAction ? "Action Required" : "Info"}
                  </span>
                </div>
                <p className="truncate text-xs text-muted-foreground">{n.body}</p>
              </div>

              {n.linkLabel && (
                <button
                  type="button"
                  onClick={() => toast(n.linkToast!)}
                  className="shrink-0 text-sm font-semibold text-primary hover:underline"
                >
                  {n.linkLabel}
                </button>
              )}

              {n.kind === "action" && !isDone && (
                <Button
                  size="sm"
                  onClick={() => {
                    onAcknowledge(n.id);
                    toast.success(`${n.title} acknowledged.`);
                  }}
                >
                  Acknowledge
                </Button>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
