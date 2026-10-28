import { useState } from "react";
import { CalendarDays, Newspaper, TrendingUp } from "lucide-react";
import { toast } from "sonner";
import { LOCAL_CONTENT, type OfficeId } from "@/lib/offices";

export function LocalContextSection({ officeId }: { officeId: OfficeId }) {
  const content = LOCAL_CONTENT[officeId];
  const [going, setGoing] = useState(false);

  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-sm font-semibold tracking-tight text-foreground">
        {content.sectionTitle}
      </h3>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {/* Local Market Snapshot */}
        <div className="rounded-lg border border-border bg-card p-4 shadow-card">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
            <p className="text-xs font-semibold text-foreground">{content.market.header}</p>
          </div>
          <ul className="mt-3 space-y-1.5">
            {content.market.stats.map((s) => (
              <li key={s.label} className="flex items-baseline justify-between gap-2 text-xs">
                <span className="text-muted-foreground">{s.label}</span>
                <span className="font-semibold text-foreground">{s.value}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[11px] text-muted-foreground">
            Updated daily · Data for demonstration purposes.
          </p>
        </div>

        {/* Local News */}
        <div className="rounded-lg border border-border bg-card p-4 shadow-card">
          <div className="flex items-center gap-2">
            <Newspaper className="h-4 w-4 text-muted-foreground" />
            <p className="text-xs font-semibold text-foreground">Local News</p>
          </div>
          <ul className="mt-3 divide-y divide-border">
            {content.news.map((headline) => (
              <li key={headline}>
                <button
                  type="button"
                  onClick={() => toast("This would open the full article")}
                  className="w-full py-1.5 text-left text-xs text-foreground transition-colors hover:text-primary"
                >
                  {headline}
                </button>
              </li>
            ))}
          </ul>
        </div>

        {/* Local Events */}
        <div className="rounded-lg border border-border bg-card p-4 shadow-card">
          <div className="flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-muted-foreground" />
            <p className="text-xs font-semibold text-foreground">Local Events</p>
          </div>
          <div className="mt-3 flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-medium text-foreground">{content.event.title}</p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">{content.event.detail}</p>
            </div>
            <button
              type="button"
              onClick={() => setGoing((g) => !g)}
              className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                going
                  ? "border-transparent bg-secondary text-foreground"
                  : "border-border bg-card text-foreground hover:bg-secondary"
              }`}
            >
              {going ? "✓ Going" : "RSVP"}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
