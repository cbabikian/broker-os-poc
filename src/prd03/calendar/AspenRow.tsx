import { useActiveActor } from "../store";
import { useTasksData } from "../tasks/store";
import { useResourcesData } from "../resources/store";
import { taskWeekParagraph } from "../tasks/attention";
import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { format } from "date-fns";
import { Sparkles } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import type { Actor } from "../types";
import { usePrd03Data } from "../store";
import { today } from "../dates";
import { canManageEvents } from "../events/manage";
import { canCreateShared } from "../events/eventForm";
import { ASPEN_DISCLAIMER, weekSummary } from "../aspen/aspen";
import { Button } from "@/components/ui/button";
import { PreviewTag } from "./PreviewTag";

const chip = "inline-flex items-center rounded-full border border-border bg-card px-3 py-1 text-xs font-semibold text-foreground transition-colors hover:border-primary/40 hover:bg-secondary";

/** Aspen summaries (preview). Read-only: opens a summary or a prefilled, unsaved form. */
export function AspenRow({ actor, mode = "schedule", contextId }: { actor: Actor; mode?: "schedule" | "discovery"; contextId?: string | undefined }) {
  const data = usePrd03Data();
  const signedIn = useActiveActor();
  const tasks = useTasksData();
  const resources = useResourcesData();
  const [open, setOpen] = useState(false);
  const summary = useMemo(() => (open ? weekSummary(actor, data, today(), contextId, resources) : null), [open, actor, data, contextId, resources]);
  const canDraft = canManageEvents(actor) && canCreateShared(actor);
  return (
    <div className="surface-card flex flex-wrap items-center gap-2 px-4 py-2.5">
      <Sparkles className="size-4 text-primary" />
      <span className="text-sm font-semibold text-foreground">Aspen</span>
      <PreviewTag />
      {mode === "schedule" && <Button variant="outline" size="sm" className={chip} onClick={() => setOpen(true)}>Summarize my week</Button>}
      {mode === "discovery" && canDraft && <Link to="/calendar/events/new" search={{ aspen: true, from: "_origin=%2Fcalendar%2Fevents" }} className={chip}>Draft an event</Link>}
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-md">
          <SheetHeader>
            <SheetTitle className="flex items-center gap-2"><Sparkles className="size-4 text-primary" /> Your week</SheetTitle>
            {summary && <SheetDescription>{format(summary.start, "MMM d")} to {format(new Date(summary.end.getTime() - 1), "MMM d")}</SheetDescription>}
          </SheetHeader>
          {summary && (
            <div className="space-y-4 px-4 pb-6 text-sm">
              <ul className="space-y-2">{summary.lines.map((l) => <li key={l} className="leading-relaxed text-foreground">{l}</li>)}</ul>
              {summary.needsRsvp.length > 0 && (
                <div>
                  <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Needs your RSVP</p>
                  <ul className="space-y-1">{summary.needsRsvp.map((r) => (
                    <li key={r.eventId}><Link to="/calendar/events/$eventId" params={{ eventId: r.eventId }} className="text-primary hover:underline">{r.title}</Link> <span className="text-muted-foreground">· {r.when}</span></li>
                  ))}</ul>
                </div>
              )}
              {summary.clashes && summary.clashes.length > 0 && (
                <div>
                  <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Room clashes</p>
                  <ul className="list-disc space-y-1 pl-4 text-foreground">{summary.clashes.map((c) => <li key={c}>{c}</li>)}</ul>
                </div>
              )}
              <p className="leading-relaxed text-foreground">{taskWeekParagraph(signedIn.person, data, tasks)}</p>
              <p className="border-t border-border pt-3 text-xs text-muted-foreground">{ASPEN_DISCLAIMER}</p>
            </div>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
