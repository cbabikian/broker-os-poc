import type { ReactNode } from "react";
import { TriangleAlert } from "lucide-react";

/** Reusable conflict notice (rooms now; shifts and reservations later). */
export function ConflictBanner({ title, items, actions }: { title: string; items: string[]; actions?: ReactNode }) {
  return (
    <div role="alert" className="rounded-lg border border-warn/40 bg-warn-soft px-3 py-2.5 text-sm">
      <div className="flex gap-2.5">
        <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warn" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-foreground">{title}</p>
          <ul className="mt-0.5 text-muted-foreground">{items.map((i) => <li key={i}>{i}</li>)}</ul>
          {actions && <div className="mt-2 flex flex-wrap gap-2">{actions}</div>}
        </div>
      </div>
    </div>
  );
}
