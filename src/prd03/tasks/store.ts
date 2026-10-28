import { useSyncExternalStore } from "react";
import { SEED_POLL_IDS, seedTasks, TASKS_VERSION } from "./seed";
import type { TasksData } from "./types";
export const TASKS_KEY = "bos.prd03.tasks";
type StoragePort = Pick<Storage, "getItem" | "setItem" | "removeItem">;
const listeners = new Set<() => void>();
const serverData = seedTasks();
let data: TasksData | null = null;
let loaded = false;
const storage = () => { try { return typeof window === "undefined" ? null : window.localStorage; } catch { return null; } };
export function migrateTasks(parsed: TasksData): TasksData {
  // Add only newly introduced collections; preserve tasks, assignments and user edits.
  const seed = seedTasks(), added = parsed.version === 1 ? seed.tasks.filter(t => t.id.startsWith("department-sent-") && !parsed.tasks.some(old => old.id === t.id)) : [];
  const assignments = [...parsed.assignments ?? [], ...seed.assignments.filter(a => added.some(t => t.id === a.taskId))];
  const threadFor = (taskId: string, authorId: string) => assignments.find(a => a.taskId === taskId && (a.assigneeId === authorId || a.claimedById === authorId))?.id ?? assignments.find(a => a.taskId === taskId)?.id ?? null;
  const tasks = [...parsed.tasks, ...added].map(t => {
    const example = seed.tasks.find(s => s.id === t.id);
    // v4: add send-time transaction snapshots to the seeded transaction tasks only.
    if (example?.transactionSnapshot && !t.transactionSnapshot && t.relatedRecord?.id === example.relatedRecord?.id) t = { ...t, transactionSnapshot: example.transactionSnapshot };
    return parsed.version > 0 && parsed.version < 3 && example && ["received-new", "received-today", "received-changes"].includes(t.id) && t.responseFormat === "completion" && !assignments.some(a => a.taskId === t.id && a.response !== null) ? { ...t, responseFormat: example.responseFormat } : t;
  });
  // v5: seeded polls gain options, deadlines and results; other tasks and user edits are untouched.
  const polls = (parsed.version ?? 0) < 5 ? seed.tasks.filter(t => SEED_POLL_IDS.includes(t.id)) : [];
  const keepAssignments = polls.length ? assignments.filter(a => !SEED_POLL_IDS.includes(a.taskId)).concat(seed.assignments.filter(a => SEED_POLL_IDS.includes(a.taskId))) : assignments;
  const finalTasks = polls.length ? [...tasks.filter(t => !SEED_POLL_IDS.includes(t.id)), ...polls] : tasks;
  // Repair only the untouched invalid Training owner; preserve responses, history and other edits.
  const repaired = (parsed.version ?? 0) < 6 ? keepAssignments.map(a => a.id === "department-5-a0" && a.departmentId === "training" && a.assigneeId === "sam-ellis" && !parsed.departments?.find(d => d.id === "training")?.memberIds.includes("sam-ellis") ? { ...a, assigneeId: parsed.departments?.find(d => d.id === "training")?.memberIds.includes("chris-boone") ? "chris-boone" : null } : a) : keepAssignments;
  return { ...parsed, version: Math.max(parsed.version ?? 0, TASKS_VERSION), tasks: finalTasks, assignments: repaired, departments: parsed.departments ?? [], groups: parsed.groups ?? [], comments: (parsed.comments ?? []).map(c => c.assignmentId !== undefined ? c : { ...c, assignmentId: threadFor(c.taskId, c.authorId) }), history: (parsed.history ?? []).map(h => h.assignmentId !== undefined ? h : { ...h, assignmentId: h.action === "sent" ? null : threadFor(h.taskId, h.actorId) }) };
}
export function readTasks(port: StoragePort): TasksData {
  try {
    const parsed = JSON.parse(port.getItem(TASKS_KEY) ?? "null") as TasksData | null;
    if (parsed && Array.isArray(parsed.tasks)) {
      if (parsed.version >= TASKS_VERSION && [parsed.assignments, parsed.departments, parsed.groups, parsed.comments, parsed.history].every(Array.isArray)) return parsed;
      const next = migrateTasks(parsed); port.setItem(TASKS_KEY, JSON.stringify(next)); return next;
    }
  } catch { /* only malformed task data is seeded */ }
  const seed = seedTasks(); try { port.setItem(TASKS_KEY, JSON.stringify(seed)); } catch { /* Keep a usable in-memory fallback when storage is unavailable. */ } return seed;
}
export function resetTasks(port: StoragePort | null = storage()) {
  port?.removeItem(TASKS_KEY); data = port ? readTasks(port) : seedTasks(); listeners.forEach(l => l());
}
export function getTasksData() {
  const port = storage();
  if (!loaded && port) {
    loaded = true; data = readTasks(port);
    window.addEventListener("storage", e => { if (e.key === TASKS_KEY) { data = readTasks(port); listeners.forEach(l => l()); } });
  }
  return data ?? serverData;
}
const subscribe = (l: () => void) => { listeners.add(l); return () => listeners.delete(l); };
export const useTasksData = () => useSyncExternalStore(subscribe, getTasksData, () => serverData);
export function updateTasks(fn: (current: TasksData) => TasksData) {
  const next = fn(getTasksData());
  try { storage()?.setItem(TASKS_KEY, JSON.stringify(next)); } catch { /* Memory remains usable if browser storage is unavailable. */ } data = next;
  listeners.forEach(l => l());
}