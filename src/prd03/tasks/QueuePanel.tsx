import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import type { Actor, Person } from "../types";
import type { Task, TasksData } from "./types";
import { runQueueAction } from "./actions";
import { assignableMembers, handledByText, queueAccess, queueAgeText, queueAssignment, queueDepartment, queueOwnerId } from "./queue";

/** Ownership and queue controls for a department queue item. */
export function QueuePanel({ task, data, actor, people, draftText }: { task: Task; data: TasksData; actor: Actor; people: Person[]; draftText: string }) {
  const [pick, setPick] = useState(""), [note, setNote] = useState(""), [confirm, setConfirm] = useState(false), [message, setMessage] = useState("");
  const department = queueDepartment(task, data), assignment = queueAssignment(task, data);
  if (!department || !assignment) return null;
  const owner = queueOwnerId(assignment), ownerPerson = people.find(p => p.id === owner);
  const ownership = assignment.assigneeId ? `Assigned to ${ownerPerson?.name}` : assignment.claimedById ? `Claimed by ${ownerPerson?.name}` : "Unassigned";
  const claim = queueAccess(task, data, actor, people, "claim"), release = queueAccess(task, data, actor, people, "release"), assign = queueAccess(task, data, actor, people, "assign"), unassign = queueAccess(task, data, actor, people, "unassign");
  const run = (action: Parameters<typeof runQueueAction>[3]) => { const r = runQueueAction(task.id, actor, people, action); setMessage(r.allowed ? "" : r.reason); if (r.allowed) { toast.success(r.reason); setPick(""); setNote(""); } else if (r.conflict) toast.error(r.reason); };
  const showRelease = assignment.claimedById === actor.person.id;
  return <section className="space-y-3 rounded-lg border border-border p-4" aria-label="Department queue">
    <div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold">{department.name} queue</h3><Badge variant="outline">{ownership}</Badge><span className="text-xs text-muted-foreground">{queueAgeText(task)}</span></div>
    {task.createdById === actor.person.id && <p className="text-xs font-medium">{handledByText(task, data, people)}</p>}
    <div className="flex flex-wrap gap-2">
      {!owner && claim.allowed && <Button size="sm" onClick={() => run({ type: "claim" })} disabled={!claim.allowed} title={claim.allowed ? undefined : claim.reason}>Claim</Button>}
      {showRelease && <Button size="sm" variant="outline" disabled={!release.allowed} title={release.allowed ? undefined : release.reason} onClick={() => draftText.trim() ? setConfirm(true) : run({ type: "release" })}>Release</Button>}
    </div>
    {showRelease && !release.allowed && <p className="text-xs text-muted-foreground">{release.reason}</p>}
    {!owner && !claim.allowed && <p className="text-xs text-muted-foreground">{claim.reason}</p>}
    {assign.allowed ? <div className="space-y-2 border-t border-border pt-3">
      <p className="text-xs font-medium">{owner ? "Reassign" : "Assign"} to a {department.name} member</p>
      <Select value={pick} onValueChange={setPick}><SelectTrigger aria-label="Assign to member"><SelectValue placeholder="Choose a member" /></SelectTrigger><SelectContent>{assignableMembers(department, people).filter(p => p.id !== owner).map(p => <SelectItem key={p.id} value={p.id}>{p.name}{department.managerIds.includes(p.id) ? " · Manager" : ""}</SelectItem>)}</SelectContent></Select>
      <Textarea aria-label="Assignment note" placeholder="Optional note" value={note} maxLength={500} onChange={e => setNote(e.target.value)} />
      <div className="flex flex-wrap gap-2"><Button size="sm" disabled={!pick} onClick={() => run({ type: "assign", personId: pick, note })}>{owner ? "Reassign" : "Assign"}</Button>{owner && <Button size="sm" variant="outline" disabled={!unassign.allowed} onClick={() => run({ type: "unassign", note })}>Unassign</Button>}</div>
    </div> : isQueueMember(department, actor) && <p className="border-t border-border pt-3 text-xs text-muted-foreground">Assign and reassign: {assign.reason}</p>}
    {message && <p role="alert" className="text-xs text-urgent">{message}</p>}
    <AlertDialog open={confirm} onOpenChange={setConfirm}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Release this task?</AlertDialogTitle><AlertDialogDescription>Your unsent response draft will be discarded and the task returns to Unassigned.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Keep it</AlertDialogCancel><AlertDialogAction onClick={() => run({ type: "release" })}>Release</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
  </section>;
}
const isQueueMember = (d: { memberIds: string[] }, actor: Actor) => d.memberIds.includes(actor.person.id);
