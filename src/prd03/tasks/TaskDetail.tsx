import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Select, SelectTrigger, SelectContent, SelectItem, SelectValue } from "@/components/ui/select";
import { PersonAvatar } from "../calendar/PersonAvatar";
import { PermissionDenied } from "../calendar/Panels";
import { useActiveActor, usePrd03Data } from "../store";
import { can } from "../permissions";
import { useTasksData } from "./store";
import { taskItem, dueText } from "./selectors";
import { answerText, COMMENT_LIMIT, myTaskAssignment, privateHistory, responseAccess, threadAssignments, threadComments } from "./detail";
import { addTaskComment, markTaskViewed, reopenPersonal, submitTaskResponse } from "./actions";
import { SenderTaskPanel } from "./SenderTaskPanel";
import { senderAccess } from "./manage";
import { QueuePanel } from "./QueuePanel";
import { TransactionCard } from "./TransactionCard";
import { runQueueAction } from "./actions";
import { PollAnswer, PollResults } from "./PollPanel";
import { pollCountdown } from "./polls";
import { useActingActor } from "../HomeStateProvider";
import { mayOverseeTask, OVERSIGHT_BANNER } from "./oversight";
import { pollResultsAccess } from "./polls";
import { syncPollClosures } from "./pollActions";

export function TaskDetail({ taskId, oversight = false }: { taskId: string; oversight?: boolean }) {
  const actor = useActiveActor(), directory = usePrd03Data(), data = useTasksData();
  const managerActor = useActingActor();
  const task = data.tasks.find(t => t.id === taskId);
  const [text, setText] = useState(""), [choice, setChoice] = useState(""), [editing, setEditing] = useState(false), [comment, setComment] = useState(""), [threadId, setThreadId] = useState(""), [error, setError] = useState("");
  useEffect(() => { syncPollClosures(); }, [taskId]);
  useEffect(() => { markTaskViewed(taskId, actor, directory.people); setEditing(false); setText(""); setChoice(""); setComment(""); setThreadId(""); setError(""); }, [taskId, actor.person.id]);
  if (!task) return <PermissionDenied body="This task could not be found. It may have been removed." />;
  const managerView = mayOverseeTask(task, data, directory.people, managerActor).allowed;
  if (oversight && !managerView || !can(actor, "view", taskItem(task, data, directory.people, actor)).allowed && !managerView) return <PermissionDenied body="This task isn't assigned or shared with you, and you don't manage its owning unit." />;
  const person = (id: string) => directory.people.find(p => p.id === id);
  const assignment = myTaskAssignment(task, data, actor), threads = threadAssignments(task, data, actor), thread = threads.find(a => a.id === threadId) ?? threads[0];
  const mayManage=senderAccess(task,data,actor,directory.people).allowed;
  const comments = thread ? threadComments(task, data, actor, thread.id) : [];
  const access = responseAccess(task, data, actor, directory.people), readonly = ["completed", "closed", "recalled"].includes(task.status);
  const sender = task.sentAs.type === "department" ? data.departments.find(d => task.sentAs.type === "department" && task.sentAs.departmentId === d.id)?.name : person(task.createdById)?.name ?? "Foundation";
  const submit = (value: unknown) => { const result = submitTaskResponse(taskId, actor, directory.people, value); setError(result.allowed ? "" : result.reason); if (result.allowed) { setEditing(false); toast.success(result.reason); } };
  const sendComment = () => { if (!thread) return; const result = addTaskComment(taskId, thread.id, actor, directory.people, comment); setError(result.allowed ? "" : result.reason); if (result.allowed) { setComment(""); toast.success(result.reason); } };
  const state = assignment?.reviewState === "pending" ? "Waiting for the sender to review" : assignment?.state.replaceAll("_", " ") ?? task.status.replaceAll("_", " ");
  return <div className="space-y-6 text-sm">
    {(oversight || managerView && !assignment && !mayManage) && <p role="status" className="rounded-md border border-border bg-muted p-3">{OVERSIGHT_BANNER}</p>}
    <div className="flex flex-wrap gap-2">{task.kind === "poll" ? <><Badge variant="outline">Poll</Badge><Badge variant="secondary">{pollCountdown(task)}</Badge></> : <><Badge variant="outline">{task.kind}</Badge><Badge variant="secondary">{task.status.replaceAll("_", " ")}</Badge></>}{task.sourceType === "system" && <Badge variant="outline">Preview</Badge>}</div>
    <div className="space-y-3"><div className="flex items-center gap-2"><PersonAvatar person={person(task.createdById)} /><span className="text-muted-foreground">From</span><span>{sender}</span></div><div className="space-y-2"><p className="text-xs text-muted-foreground">To</p>{(mayManage?data.assignments.filter(a=>a.taskId===taskId):assignment?[assignment]:[]).map(a => {
      const recipient = person(a.assigneeId ?? a.claimedById ?? "");
      return <div key={a.id} className="flex flex-wrap items-center gap-2"><PersonAvatar person={recipient} /><span>{recipient?.name ?? data.departments.find(d => d.id === a.departmentId)?.name ?? "Unassigned"}</span><Badge variant="outline" className="text-[10px]">{a.state.replaceAll("_", " ")}</Badge></div>;
    })}</div></div>
    <dl className="grid grid-cols-[64px_minmax(0,1fr)] gap-2 text-xs"><dt className="text-muted-foreground">Sent</dt><dd>{new Date(task.createdAt).toLocaleString("en-US")}</dd><dt className="text-muted-foreground">{task.kind === "poll" ? "Closes" : "Due"}</dt><dd>{task.kind === "poll" && task.status !== "closed" && task.dueAt ? new Date(task.dueAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : dueText(task)}</dd>{assignment?.completedAt && <><dt className="text-muted-foreground">Done</dt><dd>{new Date(assignment.completedAt).toLocaleString("en-US")}</dd></>}{task.closedAt && <><dt className="text-muted-foreground">Closed</dt><dd>{new Date(task.closedAt).toLocaleString("en-US")}</dd></>}</dl>
    {task.relatedRecord && <TransactionCard task={task} />}
    {task.recipients.departmentId && (assignment || can(actor, "claim", taskItem(task, data, directory.people, actor)).allowed || can(actor, "assign", taskItem(task, data, directory.people, actor)).allowed) && <QueuePanel task={task} data={data} actor={actor} people={directory.people} draftText={editing || !assignment?.respondedAt ? text || choice : ""} />}
    {(task.kind !== "poll" || task.description) && <section><h3 className="mb-2 font-semibold">{task.kind === "poll" ? "Context" : "Request"}</h3><p className="whitespace-pre-wrap break-words text-muted-foreground">{task.description}</p></section>}
    {task.kind === "poll" && task.options && <section><h3 className="mb-2 font-semibold">Options</h3><ul className="list-disc pl-5 text-muted-foreground">{task.options.map(o => <li key={o}>{o}</li>)}</ul></section>}
    {task.kind==="poll"&&pollResultsAccess(task,data,managerActor,directory.people).allowed&&<PollResults task={task} data={data} actor={managerActor} people={directory.people}/>}
    {mayManage&&task.kind!=="personal"&&task.kind!=="poll"&&<SenderTaskPanel task={task} data={data} actor={actor} people={directory.people} onThread={id=>{setThreadId(id);setComment("");document.getElementById(`task-comments-${taskId}`)?.scrollIntoView({block:"start",behavior:"smooth"});}}/>}
    {task.kind === "poll" ? <PollAnswer task={task} data={data} actor={actor} people={directory.people} /> : <section className="space-y-3 border-t border-border pt-4"><h3 className="font-semibold">Your response</h3>
      {task.status === "recalled" ? <p className="text-urgent">This task was recalled</p> : task.status === "closed" ? <p className="text-muted-foreground">This task is closed and read-only.</p> : <>
      {assignment?.reviewState === "changes_requested" && <div className="rounded-lg border border-warn/30 bg-warn-soft p-3 text-warn"><p className="font-semibold">Changes requested</p><p className="mt-1">{data.history.filter(h=>h.taskId===taskId&&h.assignmentId===assignment.id&&h.action==="changes").at(-1)?.note ?? comments.filter(c => c.authorId === task.createdById).at(-1)?.body ?? "Please revise your response and resubmit."}</p></div>}
      {assignment?.response !== null && assignment?.response !== undefined && <div className="space-y-2"><p className="whitespace-pre-wrap break-words">{task.responseFormat === "completion" ? "Completed" : answerText(assignment.response)}</p><p className="text-xs font-medium text-muted-foreground">{state}</p>{access.allowed && !editing && <Button variant="outline" size="sm" onClick={() => { setEditing(true); setText(typeof assignment.response === "string" ? assignment.response : ""); setChoice(typeof assignment.response === "string" ? assignment.response : ""); }}>Change response</Button>}</div>}
      {task.kind === "personal" && task.status === "completed" ? <Button variant="outline" onClick={() => { const result = reopenPersonal(taskId, actor, directory.people); if (result.allowed) toast.success(result.reason); else setError(result.reason); }}>Reopen</Button> : readonly || assignment?.state === "completed" ? <p className="text-muted-foreground">This task is completed and read-only.</p> : access.allowed && (!assignment?.respondedAt || editing || assignment.state === "changes_requested") ? <>
        {task.responseFormat === "completion" ? <Button onClick={() => submit(true)}>Mark complete</Button> : task.responseFormat === "yes_no" ? <div className="flex gap-2"><Button onClick={() => submit(true)}>Yes</Button><Button variant="outline" onClick={() => submit(false)}>No</Button></div> : <div className="space-y-2">
        {task.responseFormat === "multiple_choice" ? <fieldset className="space-y-2"><legend className="mb-2 text-xs text-muted-foreground">Choose one option</legend>{task.options?.map(option => <label key={option} className="flex items-center gap-2"><input type="radio" name={`response-${task.id}`} checked={choice === option} onChange={() => setChoice(option)} />{option}</label>)}</fieldset> : <><label htmlFor={`response-${task.id}`} className="text-xs text-muted-foreground">Response</label>{task.responseFormat === "short_text" ? <Input id={`response-${task.id}`} value={text} maxLength={200} onChange={e => setText(e.target.value)} /> : <Textarea id={`response-${task.id}`} value={text} maxLength={2000} onChange={e => setText(e.target.value)} />}<p className="text-right text-xs text-muted-foreground">{text.length}/{task.responseFormat === "short_text" ? 200 : 2000}</p></>}
        <Button onClick={() => submit(task.responseFormat === "multiple_choice" ? choice : text)}>Submit</Button></div>}
      </> : !access.allowed && !assignment ? <div className="space-y-2"><p className="text-muted-foreground">{access.reason}</p>{task.recipients.departmentId && can(actor, "claim", taskItem(task, data, directory.people, actor)).allowed && <Button variant="outline" onClick={() => { const r = runQueueAction(taskId, actor, directory.people, { type: "claim" }); if (r.allowed) toast.success(r.reason); else { setError(r.reason); if (r.conflict) toast.error(r.reason); } }}>Claim</Button>}</div> : null}
      </>}
      {error && <p role="alert" className="text-urgent">{error}</p>}
    </section>}
    <section id={`task-comments-${taskId}`} className="space-y-3 border-t border-border pt-4"><h3 className="font-semibold">Comments</h3>{mayManage && threads.length > 1 && <Select value={thread?.id ?? ""} onValueChange={setThreadId}><SelectTrigger aria-label="Recipient thread"><SelectValue /></SelectTrigger><SelectContent>{threads.map(a => <SelectItem key={a.id} value={a.id}>{person(a.assigneeId ?? a.claimedById ?? "")?.name ?? "Department"}</SelectItem>)}</SelectContent></Select>}
      {thread && task.recipients.departmentId && thread.departmentId === task.recipients.departmentId && <p className="text-xs text-muted-foreground">Shared with the {data.departments.find(d => d.id === task.recipients.departmentId)?.name} team</p>}
      {comments.map(c => <div key={c.id} className="flex items-start gap-2"><PersonAvatar person={person(c.authorId)} /><div className="min-w-0"><p className="text-xs font-semibold">{person(c.authorId)?.name} <span className="font-normal text-muted-foreground">· {new Date(c.createdAt).toLocaleString("en-US")}</span></p><p className="mt-1 whitespace-pre-wrap break-words">{c.body}</p></div></div>)}
      {thread && !readonly && <div className="space-y-2"><label htmlFor={`comment-${task.id}`} className="text-xs text-muted-foreground">Add a comment</label><Textarea id={`comment-${task.id}`} value={comment} maxLength={COMMENT_LIMIT} onChange={e => setComment(e.target.value)} onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); sendComment(); } }} /><div className="flex items-center justify-between"><span className="text-xs text-muted-foreground">{comment.length}/{COMMENT_LIMIT}</span><Button size="sm" onClick={sendComment}>Send comment</Button></div></div>}
      {!thread && <p className="text-xs text-muted-foreground">No comment thread is shared with you.</p>}
    </section>
    <section className="space-y-3 border-t border-border pt-4"><h3 className="font-semibold">History</h3><div className="border-l border-border pl-4"><p className="mb-3 text-xs"><strong>{sender}</strong> sent this task <span className="text-muted-foreground">· {new Date(task.createdAt).toLocaleString("en-US")}</span></p>{privateHistory(task, data, actor).map(h => <p key={h.id} className="mb-3 text-xs"><strong>{person(h.actorId)?.name ?? "Foundation"}</strong> · {h.summary}<span className="mt-1 block text-muted-foreground">{new Date(h.at).toLocaleString("en-US")}</span></p>)}</div></section>
  </div>;
}