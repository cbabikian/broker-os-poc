import type { Actor } from '../types';
import { addNotification, getPrd03Data, logAudit } from '../store';
import { buildActor } from '../seed';
import { eligibilityHostNotices, holdableResource } from './eventHolds';
import { getResourcesData, updateResources } from './store';
import type { Resource } from './types';
import { creationDefaults, hasResourceHistory, mayConfigureResource, resourceEffects, validateResource } from './manage';
export function saveResource(input: Resource,actor: Actor,confirmed=false) {
 const data=getResourcesData(),old=input.id?data.resources.find(r=>r.id===input.id):undefined;
 if(input.id&&!old) throw Error('This resource is unavailable.');
 const next={...input,name:input.name.trim(),description:input.description.trim(),location:input.location.trim(),amenities:[...new Set(input.amenities.map(a=>a.trim()).filter(Boolean))],publicationUnitId:input.ownerUnitId};
 const errors=validateResource(next,data,actor,old); if(errors.length) throw Error(errors.join(' '));
 if(old&&!confirmed&&(old.ownerUnitId!==next.ownerUnitId || (old.status!=='inactive'&&next.status==='inactive'))) throw Error('Confirm the owning unit or status change first.');
 const saved=old ? (old.reservationType===next.reservationType?{...next,hours:old.hours,slotStep:old.slotStep,openRules:old.openRules,shiftRules:old.shiftRules}:creationDefaults(next)) : creationDefaults({...next,id:crypto.randomUUID()});
 updateResources(d=>({...d,resources:old?d.resources.map(r=>r.id===saved.id?saved:r):[...d.resources,saved]}));
 const effects=resourceEffects(old,saved,actor,data);logAudit(effects.audit);effects.notifications.forEach(addNotification); if(old&&holdableResource(saved)) eligibilityHostNotices(old,saved,getPrd03Data().events,getPrd03Data(),buildActor).forEach(addNotification); return saved;
}
export function setResourceStatus(id: string,status: Resource['status'],actor: Actor) { const r=getResourcesData().resources.find(r=>r.id===id);if(!r)throw Error('Resource unavailable.');return saveResource({...r,status},actor,true); }
export function deleteResource(id:string,actor:Actor) { const data=getResourcesData(),r=data.resources.find(r=>r.id===id); if(!r||!mayConfigureResource(actor,r).allowed)throw Error('You cannot manage this resource.');if(hasResourceHistory(r,data))throw Error('This resource has booking or assignment history. Deactivate it instead.');updateResources(d=>({...d,resources:d.resources.filter(r=>r.id!==id)}));logAudit(resourceEffects(r,undefined,actor,data).audit); }
