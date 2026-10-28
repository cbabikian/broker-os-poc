import type { Actor, Person } from "../types";
import { can } from "../permissions";
import { today, startOfDay } from "../dates";
import { taskItem } from "./selectors";
import { assignmentStatus } from "./detail";
import type { Task, TaskAssignment, TasksData } from "./types";

export type SenderAction = { type:"approve"|"changes"|"remind"; ids:string[]; note?:string } | {type:"due";dueMode:Task["dueMode"];dueAt:string|null;note?:string} | {type:"close"|"recall";note?:string};
export const senderAccess=(task:Task,data:TasksData,actor:Actor,people:Person[])=>can(actor,"review",taskItem(task,data,people,actor));
export const taskReadOnly=(task:Task)=>["completed","closed","recalled"].includes(task.status);
export const pendingReview=(a:TaskAssignment)=>a.state==="responded"&&a.reviewState==="pending";
export const remindedToday=(a:TaskAssignment)=>Boolean(a.lastRemindedAt&&startOfDay(new Date(a.lastRemindedAt)).getTime()===startOfDay(today()).getTime());
export const recipientState=(task:Task,a:TaskAssignment)=>task.status==="recalled"?"Recalled":task.status==="closed"&&a.state!=="completed"?"Closed":a.state.replaceAll("_"," ");
export const senderAnswer=(task:Task,a:TaskAssignment)=>a.response===null?"Pending response":task.responseFormat==="completion"&&a.response===true?"Completed":typeof a.response==="boolean"?a.response?"Yes":"No":Array.isArray(a.response)?a.response.join(", "):a.response;
export const completionProgress=(assignments:TaskAssignment[])=>`${assignments.filter(a=>a.state==="completed").length} of ${assignments.length} completed · ${assignments.filter(pendingReview).length} awaiting your review`;
export const recallCheck=(task:Task,data:TasksData)=>({allowed:!taskReadOnly(task)&&!data.assignments.some(a=>a.taskId===task.id&&(a.respondedAt!==null||a.response!==null||["responded","completed","changes_requested"].includes(a.state))),reason:"A recipient has already responded. Close instead to stop this task."});
export const affectedRecipients=(task:Task,data:TasksData,assignments:TaskAssignment[])=>[...new Set(assignments.flatMap(a=>a.assigneeId||a.claimedById?[a.assigneeId??a.claimedById??""]:data.departments.find(d=>d.id===a.departmentId)?.memberIds??[]))];
export function senderEffect(data:TasksData,taskId:string,actor:Actor,people:Person[],action:SenderAction){
  const task=data.tasks.find(t=>t.id===taskId);
  const denied=(reason:string)=>({allowed:false,reason,data,recipientIds:[] as string[],changedCount:0});
  if(!task)return denied("This task doesn't exist.");
  const access=senderAccess(task,data,actor,people);if(!access.allowed)return denied(access.reason);
  if(taskReadOnly(task))return denied("This task is read-only.");
  const note=action.note?.trim()??"";if(note.length>500)return denied("Keep the note to 500 characters or fewer.");
  const all=data.assignments.filter(a=>a.taskId===taskId), open=all.filter(a=>!["completed","closed"].includes(a.state));
  let changed:TaskAssignment[]=[],nextTask={...task},details:Record<string,unknown>={},summary="";
  if(action.type==="approve"||action.type==="changes"||action.type==="remind"){
    const ids=[...new Set(action.ids)];if(!ids.length)return denied("Select at least one recipient.");
    const selected=ids.map(id=>all.find(a=>a.id===id));if(selected.some(a=>!a))return denied("A selected recipient isn't part of this task.");
    const rows=selected.filter((a):a is TaskAssignment=>Boolean(a));
    if(action.type!=="remind"){
      if(!task.requiresReview)return denied("This task doesn't require review.");
      if(rows.some(a=>!pendingReview(a)))return denied("Only responses awaiting review can be reviewed.");
      if(action.type==="changes"&&!note)return denied("Enter a note explaining the changes needed.");
      changed=rows.map(a=>({...a,state:action.type==="approve"?"completed" as const:"changes_requested" as const,reviewState:action.type==="approve"?"approved" as const:"changes_requested" as const,completedAt:action.type==="approve"?today().toISOString():null}));
      summary=action.type==="approve"?`Approved ${changed.length} response${changed.length===1?"":"s"}`:`Requested changes from ${changed.length} recipient${changed.length===1?"":"s"}`;
    }else{
      changed=rows.filter(a=>!["completed","closed"].includes(a.state)&&!remindedToday(a)).map(a=>({...a,lastRemindedAt:today().toISOString()}));
      if(!changed.length)return denied("These recipients were reminded today or have already completed.");
      summary=`Reminded ${changed.length} recipient${changed.length===1?"":"s"}`;
    }
  }else if(action.type==="due"){
    if(action.dueMode!=="date"&&action.dueMode!=="when_available")return denied("Choose a due date or When available.");
    if(action.dueMode==="date"&&(!action.dueAt||!Number.isFinite(Date.parse(action.dueAt))||new Date(action.dueAt)<=today()))return denied("Choose a future date and time.");
    const dueAt=action.dueMode==="when_available"?null:new Date(action.dueAt??"").toISOString();
    if(task.dueAt===dueAt&&task.dueMode===action.dueMode)return denied("Choose a different due date.");
    changed=open.map(a=>({...a,dueAt}));nextTask={...nextTask,dueAt,dueMode:action.dueMode};details={oldDueAt:task.dueAt,newDueAt:dueAt,oldDueMode:task.dueMode,newDueMode:action.dueMode};
    summary=`Changed due date from ${task.dueAt?new Date(task.dueAt).toLocaleString("en-US"):"When available"} to ${dueAt?new Date(dueAt).toLocaleString("en-US"):"When available"}`;
  }else{
    if(action.type==="recall"&&!recallCheck(task,data).allowed)return denied(recallCheck(task,data).reason);
    changed=open.map(a=>({...a,state:"closed" as const,reviewState:"not_required" as const}));nextTask={...nextTask,status:action.type==="close"?"closed":"recalled",closedAt:today().toISOString()};summary=action.type==="close"?"Closed task":"Recalled task";
  }
  const at=today().toISOString(),assignments=data.assignments.map(a=>changed.find(c=>c.id===a.id)??(action.type==="due"&&a.taskId===taskId&&a.state==="completed"&&a.dueAt===undefined?{...a,dueAt:task.dueAt}:a));
  nextTask={...nextTask,updatedAt:at,status:assignmentStatus(nextTask,assignments.filter(a=>a.taskId===taskId))};
  const historyIds=action.type==="approve"||action.type==="changes"||action.type==="remind"?changed.map(a=>a.id):[null];
  const history=historyIds.map(assignmentId=>({id:crypto.randomUUID(),taskId,assignmentId,actorId:actor.person.id,action:action.type,summary:summary+(note?` · ${note}`:""),at,note,details}));
  const comments=note&&(action.type==="approve"||action.type==="changes")?changed.map(a=>({id:crypto.randomUUID(),taskId,assignmentId:a.id,authorId:actor.person.id,body:note,createdAt:at})):[];
  return {allowed:true,reason:summary,data:{...data,tasks:data.tasks.map(t=>t.id===taskId?nextTask:t),assignments,history:[...data.history,...history],comments:[...data.comments,...comments]},recipientIds:affectedRecipients(task,data,changed),changedCount:changed.length};
}