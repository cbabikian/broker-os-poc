import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { CheckCircle2, Circle, ListChecks, Plus } from "lucide-react";
import { FoundationShell } from "@/v2/components/foundation/FoundationShell";
import {
  Btn,
  Card,
  Chip,
  DealLink,
  EmptyState,
  PageHeader,
  Segmented,
  type Tone,
} from "@/v2/components/kit";
import { createTask, toggleTask } from "@/v2/domain/actions";
import { daysFrom, personOf, relDay } from "@/v2/domain/format";
import { useActor, useData } from "@/v2/domain/store";
import type { Task, TaskSource } from "@/v2/domain/types";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/v2/tasks")({
  validateSearch: (s: Record<string, unknown>): { new?: string } =>
    s["new"] ? { new: String(s["new"]) } : {},
  head: () => ({ meta: [{ title: "Tasks | Foundation" }] }),
  component: TasksPage,
});

const SOURCE: Record<TaskSource, { label: string; tone: Tone }> = {
  review: { label: "Correction", tone: "urgent" },
  phase: { label: "Deal step", tone: "info" },
  notice: { label: "Notice", tone: "brand" },
  department: { label: "Department", tone: "warn" },
  personal: { label: "Personal", tone: "muted" },
  onboarding: { label: "Onboarding", tone: "brand" },
};

type View = "mine" | "sent" | "done";

function TasksPage() {
  const data = useData();
  const actor = useActor();
  const search = Route.useSearch();
  const [view, setView] = useState<View>("mine");
  const [source, setSource] = useState<TaskSource | "all">("all");
  const [composing, setComposing] = useState(Boolean(search.new));

  const mine = data.tasks.filter((t) => t.assigneeId === actor.id);
  const base =
    view === "mine"
      ? mine.filter((t) => !t.done)
      : view === "done"
        ? mine.filter((t) => t.done)
        : data.tasks.filter((t) => t.fromId === actor.id && t.assigneeId !== actor.id);
  const list = base
    .filter((t) => source === "all" || t.source === source)
    .sort((a, b) => (a.due ?? "9").localeCompare(b.due ?? "9"));
  const overdue = mine.filter((t) => !t.done && (daysFrom(data.now, t.due) ?? 1) < 0).length;

  return (
    <FoundationShell>
      <PageHeader
        icon={ListChecks}
        title="Tasks"
        subtitle="One inbox: corrections from review, deal steps, notices, department and personal tasks."
        actions={
          <Btn onClick={() => setComposing((v) => !v)}>
            <Plus className="size-4" /> New task
          </Btn>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Segmented
          value={view}
          onChange={setView}
          options={[
            { value: "mine", label: "Assigned to me", count: mine.filter((t) => !t.done).length },
            {
              value: "sent",
              label: "Sent by me",
              count: data.tasks.filter((t) => t.fromId === actor.id && t.assigneeId !== actor.id)
                .length,
            },
            { value: "done", label: "Completed" },
          ]}
        />
        {overdue > 0 && view === "mine" && <Chip tone="urgent">{overdue} overdue</Chip>}
        <div className="ml-auto flex flex-wrap gap-1">
          {(
            ["all", "review", "phase", "notice", "onboarding", "department", "personal"] as const
          ).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSource(s)}
              className={cn(
                "rounded-full px-3 py-1 text-xs font-medium",
                source === s
                  ? "bg-foreground text-background"
                  : "bg-secondary text-muted-foreground hover:text-foreground",
              )}
            >
              {s === "all" ? "All" : SOURCE[s].label}
            </button>
          ))}
        </div>
      </div>

      {composing && <Composer onDone={() => setComposing(false)} />}

      <Card pad={false}>
        {list.length === 0 ? (
          <EmptyState
            title="Nothing here"
            body="Corrections from review and deal steps land in this inbox automatically."
          />
        ) : (
          <ul className="divide-y divide-border">
            {list.map((t) => (
              <TaskRow key={t.id} task={t} showAssignee={view === "sent"} />
            ))}
          </ul>
        )}
      </Card>
    </FoundationShell>
  );
}

function TaskRow({ task, showAssignee }: { task: Task; showAssignee: boolean }) {
  const data = useData();
  const tx = data.transactions.find((t) => t.id === task.txId);
  const recruit = task.recruitId ? data.recruits.find((r) => r.id === task.recruitId) : undefined;
  const d = daysFrom(data.now, task.due);
  const who = personOf(data, showAssignee ? task.assigneeId : task.fromId);
  return (
    <li className="flex items-start gap-3 px-4 py-3">
      <button
        type="button"
        onClick={() => toggleTask(task.id)}
        aria-label={task.done ? "Mark not done" : "Mark done"}
        className="mt-0.5 text-muted-foreground hover:text-primary"
      >
        {task.done ? <CheckCircle2 className="size-5 text-ok" /> : <Circle className="size-5" />}
      </button>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={cn("text-sm font-medium", task.done && "text-muted-foreground line-through")}
          >
            {task.title}
          </span>
          <Chip tone={SOURCE[task.source].tone}>{SOURCE[task.source].label}</Chip>
        </div>
        {task.detail && <p className="mt-0.5 text-sm text-muted-foreground">{task.detail}</p>}
        <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
          <span>
            {showAssignee ? "To" : "From"} {who?.name ?? "—"}
          </span>
          {tx && (
            <>
              <span>·</span>
              <DealLink tx={tx} className="text-xs" tab="documents" />
            </>
          )}
          {recruit && (
            <>
              <span>·</span>
              <Link
                to="/v2/onboarding/$recruitId"
                params={{ recruitId: recruit.id }}
                className="font-medium text-foreground hover:text-primary hover:underline"
              >
                {recruit.name} onboarding
              </Link>
            </>
          )}
        </p>
      </div>
      {task.due && (
        <span
          className={cn(
            "shrink-0 text-xs font-medium",
            d !== null && d < 0 && !task.done ? "text-urgent" : "text-muted-foreground",
          )}
        >
          {relDay(data.now, task.due)}
        </span>
      )}
    </li>
  );
}

function Composer({ onDone }: { onDone: () => void }) {
  const data = useData();
  const actor = useActor();
  const [title, setTitle] = useState("");
  const [assignee, setAssignee] = useState(actor.id);
  const [txId, setTxId] = useState("");
  return (
    <Card className="mb-4" title="New task">
      <form
        className="grid gap-3 md:grid-cols-[1fr_200px_240px_auto]"
        onSubmit={(e) => {
          e.preventDefault();
          if (!title.trim()) return;
          createTask({
            title: title.trim(),
            source: assignee === actor.id ? "personal" : "department",
            assigneeId: assignee,
            ...(txId ? { txId } : {}),
            due: data.now,
          });
          onDone();
        }}
      >
        <input
          autoFocus
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="What needs doing?"
          className="h-9 rounded-full border border-border bg-surface px-3 text-sm outline-none focus:ring-2 focus:ring-ring/30"
        />
        <select
          value={assignee}
          onChange={(e) => setAssignee(e.target.value)}
          className="h-9 rounded-full border border-border bg-surface px-3 text-sm"
        >
          {data.people.map((p) => (
            <option key={p.id} value={p.id}>
              {p.id === actor.id ? "Me" : p.name}
            </option>
          ))}
        </select>
        <select
          value={txId}
          onChange={(e) => setTxId(e.target.value)}
          className="h-9 rounded-full border border-border bg-surface px-3 text-sm"
        >
          <option value="">No deal</option>
          {data.transactions.map((t) => (
            <option key={t.id} value={t.id}>
              {t.address}
            </option>
          ))}
        </select>
        <Btn type="submit">Add</Btn>
      </form>
    </Card>
  );
}
