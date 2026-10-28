import { getRouteApi, Link } from "@tanstack/react-router";
import { FolderOpen, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { can } from "../permissions";
import { useActiveActor, usePrd03Data } from "../store";
import { useTasksData } from "./store";
import { dueText, taskItem } from "./selectors";
import { tasksForTransaction, getTransaction, transactionAccess } from "./transactions";
import { safeReturn } from "./TransactionCard";
const route = getRouteApi("/tasks_/transact");
export function TransactRecordPage() {
  const search = route.useSearch(), data = useTasksData(), actor = useActiveActor(), directory = usePrd03Data();
  const visible = (t: (typeof data.tasks)[number]) => can(actor, "view", taskItem(t, data, directory.people, actor)).allowed;
  const task = data.tasks.find(t => t.relatedRecord?.id === search.record && visible(t));
  const transaction = getTransaction(search.record);
  const mayAttach = Boolean(transaction && transactionAccess(actor, transaction).allowed);
  const back = safeReturn(search.returnTo);
  const related = task?.relatedRecord ? tasksForTransaction(task.relatedRecord.id, data, visible) : [];
  const owner = (t: (typeof data.tasks)[number]) => t.recipients.departmentId ? data.departments.find(d => d.id === t.recipients.departmentId)?.name ?? "Department" : (t.recipients.people ?? []).map(id => directory.people.find(p => p.id === id)?.name ?? "Unknown").join(", ");
  return <div className="space-y-5">{back ? <Button asChild variant="link" className="px-0"><a href={back}>← Back to task</a></Button> : <Button asChild variant="link" className="px-0"><Link to="/tasks" search={{ task: task?.id }}>← Back to Tasks</Link></Button>}<div className="flex items-center gap-3"><FolderOpen className="size-6 text-primary" /><h1 className="text-2xl font-bold">Transact</h1></div>{task?.relatedRecord ? <><h2 className="text-xl font-semibold">{task.relatedRecord.label}</h2><p className="text-sm text-muted-foreground">{task.relatedRecord.summary}</p><div className="border-t border-border pt-5"><h3 className="font-semibold">{task.title}</h3><p className="mt-2 text-sm text-muted-foreground">{task.description}</p></div>
    <section className="space-y-3 border-t border-border pt-5" aria-label="Tasks for this transaction"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">Tasks for this transaction</h3>{mayAttach && <Button asChild size="sm" variant="outline"><Link to="/tasks/new" search={{ transaction: task.relatedRecord.id, from: `/tasks/transact?record=${task.relatedRecord.id}` }}><Plus className="size-3.5" />Send a task about this transaction</Link></Button>}</div>
      <ul className="divide-y divide-border rounded-md border border-border">{related.map(t => <li key={t.id}><Link to="/tasks/$taskId" params={{ taskId: t.id }} search={{ from: `/tasks/transact?record=${task.relatedRecord?.id}` }} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5 text-sm hover:bg-muted/50"><span className="font-medium">{t.title}</span><Badge variant="outline" className="capitalize">{t.status.replace("_", " ")}</Badge><span className="text-xs text-muted-foreground">{owner(t)} · {dueText(t)}</span></Link></li>)}</ul></section></> : <p className="text-muted-foreground">This record doesn't exist or isn't shared with you.</p>}</div>;
}
