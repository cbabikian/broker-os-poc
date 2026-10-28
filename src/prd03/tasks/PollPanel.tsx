import { useState } from "react";
import { toast } from "sonner";
import { BarChart3, Bell, Download, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import type { Actor, Person } from "../types";
import { downloadFile } from "../events/ics";
import { localDateTime } from "./create";
import { myTaskAssignment } from "./detail";
import { answerPoll, managePoll } from "./pollActions";
import { filterPollRows, longDate, pollAnswerAccess, pollClosed, pollClosedAt, pollCountdown, pollCsv, pollOptions, pollResults, pollManageAccess, remindedToday, shortDate } from "./polls";
import { addDays } from "../dates";
import type { Task, TasksData } from "./types";

/** Recipient view: vote, change until close, read-only after. Never shows others' answers. */
export function PollAnswer({ task, data, actor, people }: { task: Task; data: TasksData; actor: Actor; people: Person[] }) {
  const assignment = myTaskAssignment(task, data, actor), closed = pollClosed(task), access = pollAnswerAccess(task, data, actor, people);
  const options = pollOptions(task), mine = options.find(o => o.value === assignment?.response);
  const [editing, setEditing] = useState(false), [choice, setChoice] = useState<string>("");
  if (!assignment) return null;
  const submit = (value: string | boolean) => { const r = answerPoll(task.id, actor, people, value); if (r.allowed) { toast.success(r.reason); setEditing(false); } else toast.error(r.reason); };
  if (closed) return <section className="space-y-2 border-t border-border pt-4"><h3 className="flex items-center gap-2 font-semibold"><Lock className="size-4" />Your answer</h3><p className="text-muted-foreground">This poll closed on {shortDate(pollClosedAt(task))}</p><p>{mine ? <>Your final answer: <span className="font-semibold">{mine.label}</span></> : "You didn't respond"}</p></section>;
  const voting = !mine || editing;
  return <section className="space-y-3 border-t border-border pt-4"><h3 className="font-semibold">Your answer</h3>
    {mine && !editing && <div className="space-y-2"><p>You answered <span className="font-semibold">{mine.label}</span>{assignment.respondedAt && <span className="text-muted-foreground"> · {longDate(assignment.respondedAt)}</span>}</p>{access.allowed && <Button size="sm" variant="outline" onClick={() => { setEditing(true); setChoice(mine.label); }}>Change answer</Button>}</div>}
    {voting && access.allowed && (task.responseFormat === "yes_no" ? <div className="flex gap-2">{options.map(o => <Button key={o.label} variant={o.value === true ? "default" : "outline"} onClick={() => submit(o.value)}>{o.label}</Button>)}{editing && <Button variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>}</div> : <div className="space-y-2"><fieldset className="space-y-2"><legend className="mb-2 text-xs text-muted-foreground">Choose one option</legend>{options.map(o => <label key={o.label} className="flex items-center gap-2"><input type="radio" name={`poll-${task.id}`} checked={choice === o.label} onChange={() => setChoice(o.label)} />{o.label}</label>)}</fieldset><div className="flex gap-2"><Button disabled={!choice} onClick={() => submit(choice)}>Submit answer</Button>{editing && <Button variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>}</div></div>)}
    <p className="text-xs text-muted-foreground">You can change your answer until the poll closes. Named responses are visible only to the sender and authorized managers.</p>
  </section>;
}

/** Sender results and controls. Results render only when pollResults allows it. */
export function PollResults({ task, data, actor, people }: { task: Task; data: TasksData; actor: Actor; people: Person[] }) {
  const results = pollResults(task, data, actor, people);
  const [answer, setAnswer] = useState("all"), [unit, setUnit] = useState("all"), [confirmClose, setConfirmClose] = useState(false);
  const [deadline, setDeadline] = useState(() => localDateTime(addDays(new Date(task.dueAt ?? Date.now()), 2)));
  if (!results) return null;
  const mayManage = pollManageAccess(task, data, actor, people).allowed;
  const closed = pollClosed(task), rows = filterPollRows(results.rows, answer, unit);
  const run = (action: Parameters<typeof managePoll>[3]) => { const r = managePoll(task.id, actor, people, action); if (r.allowed) toast.success(r.reason); else toast.error(r.reason); return r.allowed; };
  const remindable = results.noResponse.filter(r => !data.assignments.some(a => a.id === r.assignmentId && remindedToday(a)));
  return <section className="space-y-5 border-t border-border pt-4" aria-label="Poll results">
    <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="flex items-center gap-2 font-semibold"><BarChart3 className="size-4" />Results</h3><Button size="sm" variant="outline" onClick={() => { downloadFile(`${task.id}-poll-responses.csv`, pollCsv(results.rows), "text/csv;charset=utf-8"); toast.success("Responses downloaded"); }}><Download className="size-4" />Export CSV</Button></div>
    <dl className="grid grid-cols-3 gap-2 text-center">{[["Invited", results.invited], ["Responded", results.responded], ["Response rate", `${results.rate}%`]].map(([l, v]) => <div key={l} className="rounded-md border border-border p-2"><dt className="text-xs text-muted-foreground">{l}</dt><dd className="text-lg font-semibold tabular-nums">{v}</dd></div>)}</dl>
    <ul className="space-y-3">{results.options.map(o => <li key={o.label} className="space-y-1"><div className="flex justify-between text-xs"><span className="font-medium">{o.label}</span><span className="tabular-nums text-muted-foreground">{o.count} · {o.percent}%</span></div><Progress value={o.percent} aria-label={`${o.label}: ${o.count} responses, ${o.percent}%`} /></li>)}</ul>
    {results.units.length > 1 && <div><h4 className="mb-2 text-xs font-semibold text-muted-foreground">By unit</h4><ul className="grid gap-1 text-xs sm:grid-cols-2">{results.units.map(u => <li key={u.unitId} className="flex justify-between rounded border border-border px-2 py-1"><span>{u.unit}</span><span className="tabular-nums">{u.responded} of {u.invited}</span></li>)}</ul></div>}
    <div className="space-y-2"><div className="flex flex-wrap gap-2"><Select value={answer} onValueChange={setAnswer}><SelectTrigger aria-label="Filter by answer" className="w-40"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All answers</SelectItem>{results.options.map(o => <SelectItem key={o.label} value={o.label}>{o.label}</SelectItem>)}<SelectItem value="none">No response</SelectItem></SelectContent></Select><Select value={unit} onValueChange={setUnit}><SelectTrigger aria-label="Filter by unit" className="w-48"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All units</SelectItem>{results.units.map(u => <SelectItem key={u.unitId} value={u.unitId}>{u.unit}</SelectItem>)}</SelectContent></Select></div>
      <Table className="table-fixed [&_td]:whitespace-normal [&_td]:break-words [&_th]:whitespace-normal"><TableHeader><TableRow><TableHead>Name</TableHead><TableHead>Office or unit</TableHead><TableHead>Answer</TableHead><TableHead>Answered</TableHead></TableRow></TableHeader><TableBody>{rows.map(r => <TableRow key={r.assignmentId}><TableCell>{r.name}</TableCell><TableCell className="text-muted-foreground">{r.unit}</TableCell><TableCell>{r.answer ?? <span className="text-muted-foreground">No response</span>}</TableCell><TableCell className="text-xs text-muted-foreground">{r.answeredAt ? longDate(r.answeredAt) : "—"}</TableCell></TableRow>)}{!rows.length && <TableRow><TableCell colSpan={4} className="text-center text-muted-foreground">No responses match these filters.</TableCell></TableRow>}</TableBody></Table></div>
    <div className="space-y-2"><div className="flex flex-wrap items-center justify-between gap-2"><h4 className="text-sm font-semibold">No response ({results.noResponse.length})</h4>{mayManage && !closed && results.noResponse.length > 0 && <Button size="sm" variant="outline" disabled={!remindable.length} onClick={() => run({ type: "remind" })}><Bell className="size-4" />{remindable.length ? `Remind ${remindable.length}` : "Reminded today"}</Button>}</div>
      {results.noResponse.length ? <ul className="flex flex-wrap gap-2">{results.noResponse.map(r => <li key={r.assignmentId}><Badge variant="outline">{r.name}</Badge></li>)}</ul> : <p className="text-xs text-muted-foreground">Everyone has responded.</p>}</div>
    {mayManage && <div className="space-y-2 rounded-md border border-border p-3"><p className="text-xs text-muted-foreground">{closed ? `Closed ${longDate(pollClosedAt(task))}. Extending reopens the poll and notifies non-respondents.` : `${pollCountdown(task)} · ${longDate(task.dueAt)}`}</p>
      <div className="flex flex-wrap items-end gap-2"><label className="text-xs text-muted-foreground">New deadline<Input aria-label="New deadline" type="datetime-local" value={deadline} onChange={e => setDeadline(e.target.value)} className="w-56" /></label><Button size="sm" variant="outline" onClick={() => run({ type: "extend", deadline })}>{closed ? "Reopen with new deadline" : "Extend deadline"}</Button>{!closed && <Button size="sm" variant="outline" onClick={() => setConfirmClose(true)}>Close early</Button>}</div></div>}
    <AlertDialog open={confirmClose} onOpenChange={setConfirmClose}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Close this poll now?</AlertDialogTitle><AlertDialogDescription>{results.noResponse.length} {results.noResponse.length === 1 ? "person hasn't" : "people haven't"} responded and will be notified. Results stay available.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Keep open</AlertDialogCancel><AlertDialogAction onClick={() => run({ type: "close" })}>Close poll</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
  </section>;
}
