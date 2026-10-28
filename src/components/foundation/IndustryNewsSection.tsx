import { useState } from "react";
import { ExternalLink } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface Headline {
  source: string;
  headline: string;
  description: string;
  time: string;
}

const HEADLINES: Headline[] = [
  {
    source: "Austin Board of REALTORS®",
    headline: "Local MLS rules update effective October 1",
    description: "Changes to showing disclosure requirements agents should review before next month.",
    time: "3h ago",
  },
  {
    source: "Texas REALTORS®",
    headline: "State legislature proposes new earnest money guidelines",
    description: "Draft legislation could affect standard contract timelines statewide.",
    time: "6h ago",
  },
  {
    source: "Austin Business Journal",
    headline: "Downtown office-to-residential conversions accelerate",
    description: "Several major projects break ground as demand for urban housing grows.",
    time: "1d ago",
  },
  {
    source: "HousingWire",
    headline: "Mortgage rates hold steady for third straight week",
    description: "Analysts say buyer demand may pick up heading into fall.",
    time: "1d ago",
  },
  {
    source: "Summit Realty Group Blog",
    headline: "5 tips for a smoother inspection period",
    description: "Internal best practices from our top-performing agents.",
    time: "2d ago",
  },
];

export function IndustryNewsSection() {
  const [selected, setSelected] = useState<Headline | null>(null);

  return (
    <section className="flex flex-col gap-3">
      <div>
        <h3 className="text-sm font-semibold tracking-tight text-foreground">
          Industry &amp; Market News
        </h3>
        <p className="mt-0.5 text-[11px] text-muted-foreground">
          Curated by Summit Realty Group from trusted industry sources.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {HEADLINES.map((item) => (
          <button
            key={item.headline}
            type="button"
            onClick={() => setSelected(item)}
            className="flex flex-col rounded-lg border border-border bg-card p-3 text-left shadow-card transition-colors hover:bg-secondary/50"
          >
            <p className="text-[11px] font-medium text-muted-foreground">{item.source}</p>
            <p className="mt-1 text-xs font-semibold leading-snug text-foreground">
              {item.headline}
            </p>
            <p className="mt-1 line-clamp-2 text-[11px] leading-snug text-muted-foreground">
              {item.description}
            </p>
            <p className="mt-auto pt-2 text-[11px] text-muted-foreground">{item.time}</p>
          </button>
        ))}
      </div>

      <Dialog open={selected !== null} onOpenChange={(open) => !open && setSelected(null)}>
        <DialogContent>
          {selected && (
            <>
              <DialogHeader>
                <p className="text-xs font-medium text-muted-foreground">
                  {selected.source} · {selected.time}
                </p>
                <DialogTitle className="text-base">{selected.headline}</DialogTitle>
                <DialogDescription>{selected.description}</DialogDescription>
              </DialogHeader>
              <p className="flex items-center gap-1.5 rounded-md bg-secondary px-3 py-2 text-xs text-muted-foreground">
                <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                Full article would open in a new tab (external RSS content).
              </p>
            </>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
