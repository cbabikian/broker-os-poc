import type { Actor, Person } from "../types";
import { can } from "../permissions";
import { isWithin, managesUnit } from "../orgScope";
import { addDays, atTime, today } from "../dates";
import { resolveTaskAddresses } from "./selectors";
import { sendTargetItem } from "./sendingAccess";
import type { Task, TasksData } from "./types";
import { getTransaction, transactionAccess, transactionRecord } from "./transactions";

export type Target = { type: "person" | "group" | "department" | "unit"; id: string };
export interface TaskDraft { targets: Target[]; sentAs: string; title: string; description: string; format: Task["responseFormat"]; options: string[]; review: boolean; dueMode: Task["dueMode"]; due: string; transactionId: string | null }
export const FORMATS: { id: Task["responseFormat"]; label: string; description: string }[] = [
  { id: "completion", label: "Basic completion", description: "Mark the request complete." },
  { id: "yes_no", label: "Yes/No", description: "Choose yes or no." },
  { id: "short_text", label: "Short answer", description: "Reply in up to 200 characters." },
  { id: "long_text", label: "Long answer", description: "Reply in up to 2,000 characters." },
  { id: "multiple_choice", label: "Multiple choice", description: "Choose one of your options." },
];
export const localDateTime = (date: Date) => `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}T${String(date.getHours()).padStart(2,"0")}:${String(date.getMinutes()).padStart(2,"0")}`;
export const newTaskDraft = (title = ""): TaskDraft => ({ targets: [], sentAs: "me", title, description: "", format: "completion", options: ["", ""], review: false, dueMode: "date", due: localDateTime(atTime(addDays(today(),7),17)), transactionId: null });
export const draftDirty = (draft: TaskDraft, baseline: TaskDraft) => JSON.stringify(draft) !== JSON.stringify(baseline);
export const mayCreateTask = (actor: Actor) => can(actor, "send", sendTargetItem(actor,"person",actor.person.homeUnitId,actor.person.id));
export const sendAsDepartments = (actor: Actor, data: TasksData) => data.departments.filter(d => (d.memberIds.includes(actor.person.id) || d.managerIds.includes(actor.person.id) || managesUnit(actor,d.ownerUnitId)) && can(actor,"send",sendTargetItem(actor,"department",d.ownerUnitId)).allowed);
export function allTargets(actor: Actor, people: Person[], data: TasksData) {
  const scope = resolveTaskAddresses(actor,people,data);
  return [ ...scope.people.map(p => ({ type:"person" as const, id:p.id, label:p.name, secondary:p.email })), ...scope.groups.map(g => ({ type:"group" as const,id:g.id,label:g.name,secondary:`Group · ${g.memberIds.length} members` })), ...scope.departments.map(d => ({ type:"department" as const,id:d.id,label:d.name,secondary:`Department queue · ${d.memberIds.length} members` })), ...scope.units.map(u => ({ type:"unit" as const,id:u.id,label:u.name,secondary:actor.org.levels.find(l=>l.id===u.levelId)?.label ?? "Audience" })) ];
}
export function searchTargets(query: string, actor: Actor, people: Person[], data: TasksData) {
  const q = query.trim().toLowerCase(), allowed = allTargets(actor,people,data);
  const matches = allowed.filter(t => !q || `${t.label} ${t.secondary} ${t.type === "person" ? people.find(p=>p.id===t.id)?.phone ?? "" : ""}`.toLowerCase().includes(q));
  const denied = q ? people.filter(p=>!allowed.some(t=>t.type==="person"&&t.id===p.id) && (p.name.toLowerCase()===q || p.email.toLowerCase()===q || p.phone===query)).map(p=>({ name:p.name,reason:can(actor,"send",sendTargetItem(actor,"person",p.homeUnitId,p.id)).reason })) : [];
  return { matches, denied };
}
export function resolveTargets(targets: Target[], actor: Actor, people: Person[], data: TasksData) {
  const allowed = allTargets(actor,people,data), ids = new Set<string>(), errors: string[] = [];
  const departments = targets.filter(t=>t.type==="department");
  if(departments.length && (targets.length!==1)) errors.push("Send department tasks separately.");
  for(const target of targets) {
    if(!allowed.some(t=>t.type===target.type&&t.id===target.id)) { errors.push("A selected recipient is no longer within your sending permissions."); continue; }
    if(target.type==="person") ids.add(target.id);
    if(target.type==="group") data.groups.find(g=>g.id===target.id)?.memberIds.forEach(id=>ids.add(id));
    if(target.type==="unit") people.filter(p=>isWithin(actor.org,p.homeUnitId,target.id)).forEach(p=>ids.add(p.id));
    if(target.type==="department") data.departments.find(d=>d.id===target.id)?.memberIds.forEach(id=>ids.add(id));
  }
  // Unit/group fan-out is checked person-by-person as well as target-by-target.
  for(const id of ids) { const p = people.find(p=>p.id===id); if(!p || (!departments.length && !can(actor,"send",sendTargetItem(actor,"person",p.homeUnitId,p.id)).allowed)) errors.push("An audience includes people outside your sending scope."); }
  if(ids.size>200) errors.push("Choose no more than 200 people per task.");
  if(targets.length && !ids.size) errors.push("This selection has no recipients.");
  return { people:people.filter(p=>ids.has(p.id)), department:data.departments.find(d=>d.id===departments[0]?.id), errors:[...new Set(errors)] };
}
export const taskKind = (draft: TaskDraft, resolved: ReturnType<typeof resolveTargets>, actor: Actor): Task["kind"] => resolved.people.length===1 && resolved.people[0]?.id===actor.person.id && !resolved.department ? "personal" : draft.transactionId && (resolved.department || resolved.people.length) ? "transaction" : resolved.department ? "department" : resolved.people.length===1 && resolved.people[0]?.id===actor.person.id ? "personal" : "request";
export function validateTaskDraft(draft: TaskDraft, actor: Actor, people: Person[], data: TasksData) {
  const resolved = resolveTargets(draft.targets,actor,people,data), errors = [...resolved.errors];
  if(!mayCreateTask(actor).allowed) errors.push(mayCreateTask(actor).reason);
  if(!draft.targets.length) errors.push("Choose who this task goes to.");
  if(!draft.title.trim()) errors.push("Enter a title."); else if(draft.title.length>120) errors.push("Keep the title to 120 characters or fewer.");
  if(!draft.description.trim()) errors.push("Enter your request or question."); else if(draft.description.length>2000) errors.push("Keep your request to 2,000 characters or fewer.");
  if(!FORMATS.some(f=>f.id===draft.format)) errors.push("Choose a response format.");
  if(draft.format==="multiple_choice") {
    if(draft.options.length<2 || draft.options.length>10) errors.push("Add between 2 and 10 options.");
    if(draft.options.some(o=>!o.trim())) errors.push("Enter every option.");
    if(new Set(draft.options.map(o=>o.trim().toLowerCase())).size!==draft.options.length) errors.push("Options must be different.");
  }
  if(draft.dueMode!=="date"&&draft.dueMode!=="when_available") errors.push("Choose a due date or When available.");
  if(draft.dueMode==="date" && (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(draft.due) || !Number.isFinite(Date.parse(draft.due)))) errors.push("Choose a valid date and time.");
  else if(draft.dueMode==="date" && new Date(draft.due)<=today()) errors.push("Choose a future date and time.");
  if(draft.transactionId) { const t=getTransaction(draft.transactionId); if(!t) errors.push("That transaction is no longer available."); else { const access=transactionAccess(actor,t); if(!access.allowed) errors.push(access.reason); } }
  if(draft.sentAs!=="me"&&!sendAsDepartments(actor,data).some(d=>d.id===draft.sentAs)) errors.push("You can't send as this department.");
  return [...new Set(errors)];
}
export function createTaskEffect(data: TasksData, draft: TaskDraft, actor: Actor, people: Person[]) {
  const errors = validateTaskDraft(draft,actor,people,data);
  if(errors.length) return { allowed:false,reason:errors[0] ?? "Check this task.",data, task:undefined, notificationIds:[] as string[] };
  const resolved = resolveTargets(draft.targets,actor,people,data), kind=taskKind(draft,resolved,actor), at=today().toISOString(), id=crypto.randomUUID(), txn=getTransaction(draft.transactionId);
  const task: Task = { id,title:draft.title.trim(),description:draft.description.trim(),createdById:actor.person.id,sentAs:draft.sentAs==="me"?{type:"person"}:{type:"department",departmentId:draft.sentAs}, ownerUnitId:draft.sentAs==="me"?actor.person.homeUnitId:data.departments.find(d=>d.id===draft.sentAs)?.ownerUnitId??actor.person.homeUnitId,kind,sourceType:"manual",recipients:resolved.department?{departmentId:resolved.department.id}:{people:resolved.people.map(p=>p.id)},responseFormat:draft.format,...(draft.format==="multiple_choice"?{options:draft.options.map(o=>o.trim())}:{}),requiresReview:kind!=="personal"&&draft.review,dueAt:draft.dueMode==="date"?new Date(draft.due).toISOString():null,dueMode:draft.dueMode,status:kind==="request"||kind==="transaction"&&!resolved.department?"awaiting_response":"open",relatedRecord:txn?transactionRecord(txn):null,...(txn?{transactionSnapshot:{status:txn.status,sentAt:at}}:{}),createdAt:at,updatedAt:at,closedAt:null };
  const assignments = (resolved.department?[null]:resolved.people.map(p=>p.id)).map(assigneeId=>({ id:crypto.randomUUID(),taskId:id,assigneeId,departmentId:resolved.department?.id??null,claimedById:null,state:"new" as const,response:null,respondedAt:null,reviewState:"not_required" as const,completedAt:null,lastViewedAt:null }));
  const next: TasksData = { ...data,tasks:[...data.tasks,task],assignments:[...data.assignments,...assignments],history:[...data.history,{id:crypto.randomUUID(),taskId:id,assignmentId:null,actorId:actor.person.id,action:"sent",summary:kind==="personal"?"Created a personal task":`Sent to ${resolved.department?.name??`${resolved.people.length} people`}`,at},...(txn?[{id:crypto.randomUUID(),taskId:id,assignmentId:null,actorId:actor.person.id,action:"transaction_attached",summary:`Related transaction attached: ${txn.address}`,at,details:{transactionId:txn.id,status:txn.status}}]:[])] };
  return { allowed:true,reason:kind==="personal"?"Personal task created.":"Task sent.",data:next,task,notificationIds:kind==="personal"?[]:resolved.department?resolved.department.managerIds.filter(id=>id!==actor.person.id):resolved.people.map(p=>p.id) };
}