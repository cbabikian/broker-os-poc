/** Phase 7 Home card: start-the-file flags. The setup checklist, production and quick links moved to features/home/HomeRail.tsx (2026-11-16). */
import { FileWarning } from "lucide-react";
import { Btn, Card, Chip } from "@/components/kit";
import { startFileFromMls } from "@/domain/actions";
import { can, canIn } from "@/domain/permissions";
import { startFlags } from "@/domain/story";
import { useActor, useData } from "@/domain/store";
import { TraceTag } from "@/trace/TraceUI";
import { usePolished } from "@/lib/polish";

export function StartFlagsCard() {
  const polished = usePolished();
  const data = useData();
  const actor = useActor();
  const all = startFlags(data);
  const staff = actor.role !== "agent" && can(actor, "reports.view");
  const mine = all.filter((f) => f.listing.agentId === actor.id);
  // Build critic X7: staff see flags for the offices they cover, like the Associates report.
  const list = staff ? all.filter((f) => canIn(actor, "reports.view", f.agent?.officeId ?? "")) : mine;
  if (!list.length) return null;
  const h = data.settings.startDeadlineHours ?? 48;
  return (
    <div data-walk-anchor="start-flags"><Card title={<span className="flex items-center gap-2"><FileWarning className="size-4 text-amber-600" /> {staff ? "Files not started" : "Start your file"} <TraceTag id="start-file-deadline" /></span>}
      action={<Chip tone="muted">{polished ? `${h} h rule` : `Simulated MLS feed · ${h} h rule`}</Chip>}>
      <ul className="divide-y divide-border" data-testid="start-flags">
        {list.map((f) => (
          <li key={f.listing.mlsId} className="flex flex-wrap items-center gap-3 py-2.5 text-sm">
            <span className="min-w-0 flex-1">
              <span className="font-semibold">{f.listing.address}</span>{" "}
              <span className="text-muted-foreground">· {f.trigger === "purchase" ? "under contract" : "on the market"} {f.hours} h ago, no file ({f.over} h past the {h} h deadline){staff ? ` · ${f.agent?.name ?? f.listing.agentId}` : ""}</span>
            </span>
            {f.listing.agentId === actor.id && (
              <Btn size="sm" onClick={() => startFileFromMls(f.listing.mlsId)}>Start the file</Btn>
            )}
          </li>
        ))}
      </ul>
    </Card></div>
  );
}
