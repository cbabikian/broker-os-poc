import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { toast } from "sonner";
import { Chip, type Tone } from "@/components/kit";
import { clickPromo, hidePromo, recordPromoImpression } from "@/domain/actions";
import { can } from "@/domain/permissions";
import { promosFor } from "@/domain/queue";
import { useActor, useData, useSession } from "@/domain/store";
import type { PromoSource } from "@/domain/types";
import { TraceTag } from "@/trace/TraceUI";
import { cn } from "@/lib/utils";

export const SOURCE_LABEL: Record<PromoSource, string> = {
  brokerage: "From Summit",
  vendor: "Sponsored",
  lonewolf: "From Lone Wolf",
};
const SOURCE_TONE: Record<PromoSource, Tone> = {
  brokerage: "info",
  vendor: "warn",
  lonewolf: "brand",
};

/**
 * The Home banner slot (Workspace's rotating banner, rebuilt). It sits below the work that
 * needs this person, one campaign at a time, always labelled with who it's from, and anyone
 * can hide a campaign for a week. Impressions and clicks go back to the brokerage so they can
 * sell the space. Evidence: reps pitch it (Tatum @4:20, Ranch @2:58); no buyer asked for it.
 */
export function SponsoredSlot() {
  const data = useData();
  const actor = useActor();
  const { hiddenPromos } = useSession();
  const list = promosFor(data, actor, hiddenPromos);
  const [i, setI] = useState(0);
  const p = list.length ? list[i % list.length] : undefined;
  const pid = p?.id;

  useEffect(() => {
    if (pid) recordPromoImpression(pid);
  }, [pid]);

  if (!p) return null;
  return (
    <section
      aria-label="Sponsored and brokerage offers"
      data-testid="home-banner"
      className="mb-5 flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-surface px-4 py-3"
    >
      <Chip tone={SOURCE_TONE[p.source]}>
        {SOURCE_LABEL[p.source]}
        {p.sponsor ? ` · ${p.sponsor}` : ""}
      </Chip>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">{p.title}</p>
        <p className="text-xs text-muted-foreground">{p.body}</p>
      </div>
      <button
        type="button"
        onClick={() => {
          clickPromo(p.id);
          toast(`${p.cta}: opens ${p.sponsor ?? "the brokerage"}'s link (not in this prototype)`);
        }}
        className="rounded-full border border-primary/40 px-3 py-1.5 text-xs font-semibold text-primary hover:bg-accent"
      >
        {p.cta}
      </button>
      {list.length > 1 && (
        <div className="flex items-center gap-1 text-xs text-muted-foreground">
          <button
            type="button"
            aria-label="Previous offer"
            onClick={() => setI((x) => (x - 1 + list.length) % list.length)}
            className="rounded-full p-1 hover:bg-secondary"
          >
            <ChevronLeft className="size-3.5" />
          </button>
          <span className="tabular-nums">
            {(i % list.length) + 1}/{list.length}
          </span>
          <button
            type="button"
            aria-label="Next offer"
            onClick={() => setI((x) => (x + 1) % list.length)}
            className="rounded-full p-1 hover:bg-secondary"
          >
            <ChevronRight className="size-3.5" />
          </button>
        </div>
      )}
      <button
        type="button"
        aria-label="Hide this for a week"
        title="Hide this for a week"
        onClick={() => hidePromo(p.id)}
        className={cn("rounded-full p-1 text-muted-foreground hover:bg-secondary")}
      >
        <X className="size-3.5" />
      </button>
      <TraceTag id="home-banner" />
      {can(actor, "promos.manage") && (
        <Link
          to="/promos"
          className="w-full text-right text-[11px] text-muted-foreground hover:underline"
        >
          Manage Home banners
        </Link>
      )}
    </section>
  );
}
