import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { toast } from "sonner";
import { clickPromo, hidePromo, recordPromoImpression } from "@/domain/actions";
import { can } from "@/domain/permissions";
import { promosFor } from "@/domain/queue";
import { useActor, useData, useSession } from "@/domain/store";
import type { PromoSource } from "@/domain/types";
import { TraceTag } from "@/trace/TraceUI";
import { cn } from "@/lib/utils";
import { isPolished } from "@/lib/polish";
import { BANNER_PHOTO } from "./bannerPhotos";

export const SOURCE_LABEL: Record<PromoSource, string> = {
  brokerage: "From Summit",
  vendor: "Sponsored",
  lonewolf: "From Lone Wolf",
};

const ROTATE_MS = 7000;

const background = (id: string, image?: string) => {
  const layers = [BANNER_PHOTO[id], image].filter(Boolean).map((u) => `url(${u})`);
  return layers.length ? { backgroundImage: layers.join(", ") } : undefined;
};

/**
 * The Home banner (Workspace's rotating banner, rebuilt as a hero). Dan's call (Oct 31): it sits
 * at the top of Home, under the greeting, like Melissa's design. To keep the agent's work first in
 * attention it stays compact, every slide says who it's from, brokerage news rotates first, and
 * anyone can hide a slide for a week. Impressions count once per agent per day.
 * Evidence: reps pitch reselling it (Tatum @4:20, Ranch @2:58); no buyer asked for it.
 */
export function SponsoredSlot() {
  const data = useData();
  const actor = useActor();
  const { hiddenPromos } = useSession();
  const list = promosFor(data, actor, hiddenPromos);
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const n = list.length;
  const idx = n ? i % n : 0;
  const p = list[idx];
  const pid = p?.id;

  useEffect(() => {
    if (pid) recordPromoImpression(pid);
  }, [pid]);

  useEffect(() => {
    if (n < 2 || paused) return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    )
      return;
    const t = window.setInterval(() => setI((x) => x + 1), ROTATE_MS);
    return () => window.clearInterval(t);
  }, [n, paused]);

  if (!p) return null;
  return (
    <section
      aria-roledescription="carousel"
      aria-label="Brokerage and sponsored offers"
      data-testid="home-banner"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className="relative h-[200px] overflow-hidden rounded-2xl bg-neutral-800 text-white shadow-[var(--shadow-card)]"
    >
      {list.map((x, k) => (
        <div
          key={x.id}
          aria-hidden={k !== idx}
          className={cn(
            "absolute inset-0 bg-cover bg-center transition-opacity duration-700",
            k === idx ? "opacity-100" : "opacity-0",
          )}
          style={background(x.id, x.image)}
        />
      ))}
      <div className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/50 to-transparent" />

      <div className="relative flex h-full flex-col justify-center gap-1 px-6 md:px-8">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-white/85">
          <span className="mr-2 rounded-full bg-white/20 px-2 py-0.5 normal-case tracking-normal">
            {SOURCE_LABEL[p.source]}
            {p.sponsor ? ` · ${p.sponsor}` : ""}
          </span>
          {p.kicker}
        </p>
        <p className="text-xl font-semibold leading-tight md:text-2xl">{p.title}</p>
        <p className="max-w-xl text-sm text-white/85">{p.body}</p>
        <div className="mt-2">
          <button
            type="button"
            onClick={() => {
              clickPromo(p.id);
              toast(
                isPolished() ? `${p.cta}: opening ${p.sponsor ?? "the brokerage"}'s page` : `${p.cta}: opens ${p.sponsor ?? "the brokerage"}'s link (not in this prototype)`,
              );
            }}
            className="rounded-full bg-white px-4 py-1.5 text-sm font-semibold text-primary hover:bg-white/90"
          >
            {p.cta}
          </button>
        </div>
      </div>

      <div className="absolute right-3 top-3 flex items-center gap-1">
        <TraceTag id="home-banner" />
        <button
          type="button"
          aria-label="Hide this for a week"
          title="Hide this for a week"
          onClick={() => hidePromo(p.id)}
          className="rounded-full bg-black/30 p-1.5 text-white/90 hover:bg-black/50"
        >
          <X className="size-3.5" />
        </button>
      </div>

      {n > 1 && (
        <>
          <button
            type="button"
            aria-label="Previous slide"
            onClick={() => setI((x) => (x - 1 + n) % n)}
            className="absolute left-1.5 top-1/2 -translate-y-1/2 rounded-full bg-black/25 p-1 text-white/90 hover:bg-black/45"
          >
            <ChevronLeft className="size-4" />
          </button>
          <button
            type="button"
            aria-label="Next slide"
            onClick={() => setI((x) => (x + 1) % n)}
            className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-full bg-black/25 p-1 text-white/90 hover:bg-black/45"
          >
            <ChevronRight className="size-4" />
          </button>
          <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-1.5">
            {list.map((x, k) => (
              <button
                key={x.id}
                type="button"
                aria-label={`Slide ${k + 1} of ${n}`}
                aria-current={k === idx}
                onClick={() => setI(k)}
                className={cn(
                  "h-1.5 rounded-full transition-all",
                  k === idx ? "w-5 bg-white" : "w-1.5 bg-white/55",
                )}
              />
            ))}
          </div>
        </>
      )}

      {can(actor, "promos.manage") && (
        <Link
          to="/promos"
          className="absolute bottom-2.5 right-4 text-[11px] text-white/80 hover:underline"
        >
          Manage Home banners
        </Link>
      )}
      <span className="sr-only" aria-live="polite">
        {p.title}
      </span>
    </section>
  );
}
