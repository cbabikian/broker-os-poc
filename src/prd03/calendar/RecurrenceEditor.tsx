import { format } from "date-fns";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import type { Recurrence } from "../types";
import { describeRecurrence, expandOccurrences, weekdayOrdinal } from "../events/recurrence";

type Kind = "none" | "daily" | "weekdays" | "weekly" | "biweekly" | "monthly";
const WD = ["S", "M", "T", "W", "T", "F", "S"];
const WDL = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const NTH = ["1st", "2nd", "3rd", "4th", "5th"];

function kindOf(r: Recurrence | null): Kind {
  if (!r) return "none";
  if (r.freq === "weekly" && r.byWeekday?.length === 5 && [1, 2, 3, 4, 5].every((d) => r.byWeekday!.includes(d))) return "weekdays";
  return r.freq;
}

/**
 * Generic repeat editor (events now, shift schedules later). `start` is the first occurrence.
 * Value uses the shared Recurrence type; null = does not repeat.
 */
export function RecurrenceEditor({ value, onChange, start, error }: { value: Recurrence | null; onChange: (r: Recurrence | null) => void; start: Date; error?: string | undefined }) {
  const kind = kindOf(value);
  const dow = start.getDay();
  const ends: "never" | "until" | "count" = value?.until ? "until" : value?.count !== undefined ? "count" : "never";
  const keepEnd = (r: Recurrence): Recurrence => ({ ...r, ...(value?.until ? { until: value.until } : {}), ...(value?.count !== undefined ? { count: value.count } : {}) });

  const setKind = (k: Kind) => {
    if (k === "none") return onChange(null);
    const base: Recurrence =
      k === "daily" ? { freq: "daily" }
        : k === "weekdays" ? { freq: "weekly", byWeekday: [1, 2, 3, 4, 5] }
          : k === "weekly" ? { freq: "weekly", byWeekday: [dow] }
            : k === "biweekly" ? { freq: "biweekly", byWeekday: [dow] }
              : { freq: "monthly", byMonthDay: start.getDate() };
    onChange(keepEnd(base));
  };
  const toggleDay = (d: number) => {
    if (!value) return;
    const cur = value.byWeekday ?? [];
    const next = cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d].sort();
    onChange({ ...value, byWeekday: next });
  };
  const monthlyMode = value?.freq === "monthly" && value.byWeekday?.length ? "nth" : "day";
  const setMonthly = (m: string) => onChange(keepEnd(m === "nth"
    ? { freq: "monthly", byWeekday: [dow], bySetPos: weekdayOrdinal(start) }
    : { freq: "monthly", byMonthDay: start.getDate() }));
  const setEnds = (e: string) => {
    if (!value) return;
    const { until: _u, count: _c, ...rest } = value;
    if (e === "until") onChange({ ...rest, until: new Date(start.getFullYear(), start.getMonth() + 2, start.getDate(), 23, 59).toISOString() });
    else if (e === "count") onChange({ ...rest, count: 10 });
    else onChange(rest);
  };

  const preview = value
    ? expandOccurrences({ id: "preview", startAt: start.toISOString(), endAt: new Date(start.getTime() + 3600000).toISOString(), recurrence: value }, start, new Date(start.getTime() + 3 * 365 * 86400000)).slice(0, 5)
    : [];

  return (
    <div className="space-y-3">
      <div className="grid gap-3 @lg:grid-cols-2">
        <div className="space-y-1.5">
          <Label>Repeat</Label>
          <Select value={kind} onValueChange={(v) => setKind(v as Kind)}>
            <SelectTrigger aria-label="Repeat"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Does not repeat</SelectItem>
              <SelectItem value="daily">Daily</SelectItem>
              <SelectItem value="weekdays">Weekdays (Mon to Fri)</SelectItem>
              <SelectItem value="weekly">Weekly</SelectItem>
              <SelectItem value="biweekly">Every 2 weeks</SelectItem>
              <SelectItem value="monthly">Monthly</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {value && (
          <div className="space-y-1.5">
            <Label>Ends</Label>
            <Select value={ends} onValueChange={setEnds}>
              <SelectTrigger aria-label="Ends"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="never">Never</SelectItem>
                <SelectItem value="until">On date</SelectItem>
                <SelectItem value="count">After a number of times</SelectItem>
              </SelectContent>
            </Select>
          </div>
        )}
      </div>

      {(kind === "weekly" || kind === "biweekly") && (
        <div className="flex gap-1" role="group" aria-label="Repeat on">
          {WD.map((l, i) => {
            const on = !!value?.byWeekday?.includes(i);
            return (
              <button key={i} type="button" aria-pressed={on} aria-label={WDL[i]} onClick={() => toggleDay(i)}
                className={cn("flex size-8 items-center justify-center rounded-full border text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  on ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-foreground hover:bg-secondary")}>{l}</button>
            );
          })}
        </div>
      )}
      {kind === "monthly" && (
        <Select value={monthlyMode} onValueChange={setMonthly}>
          <SelectTrigger className="@lg:w-1/2" aria-label="Monthly on"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="day">On day {start.getDate()}</SelectItem>
            <SelectItem value="nth">On the {NTH[weekdayOrdinal(start) - 1]} {WDL[dow]}</SelectItem>
          </SelectContent>
        </Select>
      )}
      {value && ends === "until" && (
        <Input type="date" className="@lg:w-1/2" aria-label="End date" value={value.until ? format(new Date(value.until), "yyyy-MM-dd") : ""}
          onChange={(e) => e.target.value && onChange({ ...value, until: new Date(`${e.target.value}T23:59:00`).toISOString() })} />
      )}
      {value && ends === "count" && (
        <div className="flex items-center gap-2 text-sm">
          <Input type="number" min={1} max={52} className="w-20" aria-label="Number of times" value={value.count ?? ""}
            onChange={(e) => onChange({ ...value, count: Number(e.target.value) })} />
          <span className="text-muted-foreground">times</span>
        </div>
      )}
      {error && <p className="text-xs font-medium text-urgent">{error}</p>}
      {value && (
        <div className="rounded-lg border border-border bg-secondary/40 p-3 text-sm">
          <p className="font-medium text-foreground">{describeRecurrence(value, start)}</p>
          <p className="mt-1 text-xs text-muted-foreground">Next: {preview.map((o) => format(new Date(o.startAt), "EEE, MMM d")).join(" · ") || "None"}</p>
        </div>
      )}
    </div>
  );
}
