import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { useActingActor } from "../HomeStateProvider";
import { useResourcesData } from "./store";
import type { Resource, ShiftSlot } from "./types";
import { signupCheck, releaseCheck, shiftRulesText } from "./shifts";
import { changeMyShift } from "./shiftActions";
import { slotKey } from "./availability";
import { visibleShiftData } from "./roster";

export function ShiftRulesSummary({ resource }: { resource: Resource }) { return <p className="text-sm text-muted-foreground">{shiftRulesText(resource)}</p>; }
export function ShiftAction({ resource, slot }: { resource: Resource; slot: ShiftSlot }) {
  const actor = useActingActor(), data = visibleShiftData(useResourcesData(), actor);
  const [confirm, setConfirm] = useState(false), [failure, setFailure] = useState("");
  const mine = slot.assignedPersonIds.includes(actor.person.id);
  const check = mine ? releaseCheck(resource, slot, actor) : signupCheck(resource, slot, data, actor);
  const warnings = mine ? [] : signupCheck(resource, slot, data, actor).warnings;
  const label = mine ? "Release shift" : "Sign up";
  return <div className="min-w-0 space-y-2"><Button className="h-auto min-h-8 w-full whitespace-normal px-2 py-1 text-xs" size="sm" variant={mine ? "outline" : "default"} disabled={!check.allowed} onClick={() => setConfirm(true)}>{label}</Button>{!check.allowed && <p className="text-xs text-muted-foreground">{check.reason}</p>}{warnings.map((w) => <p key={w} className="text-xs text-warn">{w}</p>)}<Dialog open={confirm} onOpenChange={setConfirm}><DialogContent><DialogHeader><DialogTitle>{label}?</DialogTitle><DialogDescription>{resource.name} · {new Date(slot.start).toLocaleDateString("en-US", { month: "short", day: "numeric" })} · {new Date(slot.start).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}</DialogDescription></DialogHeader>{warnings.map((w) => <p key={w} className="text-sm text-warn">{w}</p>)}{failure && <p role="alert" className="text-sm text-urgent">{failure}</p>}<div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setConfirm(false)}>Back</Button><Button disabled={!check.allowed} onClick={() => { try { changeMyShift(slotKey(slot), actor, mine ? "released" : "signed_up"); toast.success(mine ? "Shift released" : "Shift confirmed"); setConfirm(false); } catch (e) { setFailure(e instanceof Error ? e.message : "Unable to update shift."); } }}>Confirm {mine ? "release" : "sign-up"}</Button></div></DialogContent></Dialog></div>;
}