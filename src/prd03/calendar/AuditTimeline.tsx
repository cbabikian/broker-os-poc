import { formatDistance, parseISO } from "date-fns";
import type { AuditEntry, Person } from "../types";
import { today } from "../dates";
import { PersonAvatar } from "./PersonAvatar";

/** Reusable activity timeline for any entity's AuditEntry records. */
export function AuditTimeline({ entries, people }: { entries: AuditEntry[]; people: Person[] }) {
  if (!entries.length) return <p className="py-6 text-center text-sm text-muted-foreground">No activity yet.</p>;
  const sorted = [...entries].sort((a, b) => b.at.localeCompare(a.at));
  const now = today();
  return (
    <ol className="relative space-y-4 border-l border-border pl-5">
      {sorted.map((a) => {
        const who = people.find((p) => p.id === a.actorId);
        const at = parseISO(a.at);
        return (
          <li key={a.id} className="relative">
            <span className="absolute -left-[27px] top-1 size-2.5 rounded-full border-2 border-card bg-primary" />
            <div className="flex items-start gap-2.5">
              <PersonAvatar person={who} className="size-6" />
              <div className="min-w-0 text-sm">
                <p className="text-foreground"><span className="font-semibold">{who?.name ?? "System"}</span> · {a.summary}</p>
                <p className="text-xs text-muted-foreground" title={at.toLocaleString()}>
                  {at > now ? "just now" : `${formatDistance(at, now)} ago`}
                </p>
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
