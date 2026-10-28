import { can } from '../permissions';
import { buildActor } from '../seed';
import { getUnit } from '../orgScope';
import { today } from '../dates';
import type { Actor, Audience, Prd03Data, AuditEntry, Notification } from '../types';
import { resourceItem, type Resource, type ResourcesData, type ResourceKind } from './types';

export const configurableUnits = (actor: Actor) => actor.org.units.filter(u => can(actor, 'configure', {kind:'resource', ownerUnitId:u.id}).allowed);
export const mayConfigureResource = (actor: Actor, r: Resource) => can(actor, 'configure', resourceItem(r));
export const managedResources = (data: ResourcesData, actor: Actor) => data.resources.filter(r => mayConfigureResource(actor,r).allowed);
export const hasResourceHistory = (r: Resource, d: ResourcesData) => d.reservations.some(b=>b.resourceId===r.id) || d.shifts.some(s=>s.resourceId===r.id && (s.assignedPersonIds.length>0 || !!s.assignments?.length));
export const upcomingCommitments = (r: Resource, d: ResourcesData) => r.reservationType==='open' ? d.reservations.filter(b=>b.resourceId===r.id && b.status==='confirmed' && new Date(b.end)>today()).length : d.shifts.filter(s=>s.resourceId===r.id && s.status!=='cancelled' && new Date(s.end)>today() && s.assignedPersonIds.length>0).length;
export const validKinds = (type: Resource['reservationType']): ResourceKind[] => type==='open' ? ['room','desk','equipment'] : ['floor_time','desk_duty','phone_duty'];
export function newResource(unitId: string): Resource { return {id:'',name:'',reservationType:'open',kind:'room',ownerUnitId:unitId,publicationUnitId:unitId,audience:{unitIds:[unitId],includeBelow:true},visibilityMode:'inherit',description:'',location:'',capacity:1,amenities:[],status:'active'}; }
export function creationDefaults(r: Resource): Resource {
 const {hours:_h,slotStep:_s,openRules:_o,shiftRules:_r,...base}=r;
 return r.reservationType==='open' ? {...base,hours:[{days:[1,2,3,4,5],opens:'08:00',closes:'18:00'}],slotStep:30,openRules:{advanceBookingDays:14,minDurationMinutes:30,maxDurationMinutes:120,maxActivePerPerson:3,cancellationNoticeHours:24}} : {...base,shiftRules:{signUpWindowDays:14,perPersonLimit:{count:4,period:'week'},releaseNoticeHours:24}};
}
export function validateResource(r: Resource, d: ResourcesData, actor: Actor, old?: Resource) {
 const errors: string[]=[];
 if(old && !mayConfigureResource(actor,old).allowed) errors.push('You cannot manage this resource.');
 if(!can(actor,'configure',resourceItem(r)).allowed) errors.push('Choose an owning unit you can manage.');
 if(!r.name.trim()) errors.push('Enter a resource name.');
 if(d.resources.some(x=>x.id!==r.id && x.ownerUnitId===r.ownerUnitId && x.name.trim().toLowerCase()===r.name.trim().toLowerCase())) errors.push('A resource with this name already exists in this owning unit.');
 if(!validKinds(r.reservationType).includes(r.kind)) errors.push('Choose a kind valid for this reservation type.');
 if(!Number.isInteger(r.capacity)||r.capacity<1) errors.push('Capacity must be a whole number of at least 1.');
 if(!['active','inactive'].includes(r.status)) errors.push('Choose active or inactive status.');
 if(!['inherit','restricted'].includes(r.visibilityMode)) errors.push('Choose a visibility mode.');
 for(const a of [JSON.stringify(r.audience)!==JSON.stringify(old?.audience)?r.audience:undefined, JSON.stringify(r.eligibility)!==JSON.stringify(old?.eligibility)?r.eligibility:undefined].filter((x):x is Audience=>!!x)) {
  if(!a.unitIds.length && !a.personIds?.length) errors.push('Choose at least one audience unit or person.');
  if(a.unitIds.some(id=>!can(actor,'configure',{kind:'resource',ownerUnitId:id}).allowed)) errors.push('Choose audience units you can manage.');

 }
 if(old && hasResourceHistory(old,d) && old.reservationType!==r.reservationType) errors.push('Reservation type is locked because booking or assignment history exists.');
 return [...new Set(errors)];
}
export function audienceSummary(a: Audience|undefined, actor: Actor) {
 if(!a) return 'Same as visibility';
 const names=a.unitIds.map(id=>getUnit(actor.org,id)?.name??id).join(', ') || 'Selected people';
 const roles=a.permissionRoles?.map(r=>r==='office_admin'?'Brokers':r==='brokerage_admin'?'Admins':r==='agent'?'Agents':r).join(' or ');
 return `${names}${a.includeBelow?' and below':''}${a.jobRoles?.length?` · ${a.jobRoles.join(', ')}`:''}${roles?` · ${roles} only`:''}`;
}
export const bookingHolders = (r: Resource,d: ResourcesData) => [...new Set([...d.reservations.filter(b=>b.resourceId===r.id && b.status==='confirmed' && new Date(b.end)>today()).flatMap(b=>[b.bookedByPersonId,...(b.onBehalfOfPersonId?[b.onBehalfOfPersonId]:[]),...(b.attendees??[])]),...d.shifts.filter(s=>s.resourceId===r.id && s.status!=='cancelled' && new Date(s.end)>today()).flatMap(s=>s.assignedPersonIds)])];
export const affectedHolders = (r: Resource, d: ResourcesData, prd: Prd03Data) => bookingHolders(r,d).filter(id=>!can(buildActor(prd,id),r.reservationType==='open'?'reserve':'signup',resourceItem(r)).allowed);
export function resourceEffects(before: Resource|undefined, after: Resource|undefined, actor: Actor,d: ResourcesData) {
 const r=after??before; if(!r) throw Error('Resource unavailable.');
 const changed=before&&after ? [...new Set([...Object.keys(before),...Object.keys(after)])].filter(k=>JSON.stringify(before[k as keyof Resource])!==JSON.stringify(after[k as keyof Resource])) : ['resource'];
 const action=!before?'created':!after?'deleted':before.status!==after.status?after.status==='inactive'?'deactivated':'reactivated':'edited';
 const audit: Omit<AuditEntry,'id'|'at'>={entityType:'resource',entityId:r.id,actorId:actor.person.id,action,summary:`${r.name} · ${action}`,details:{changed,before:before??null,after:after??null}};
 const notify=!!before&&!!after&&((before.status!=='inactive'&&after.status==='inactive')||before.ownerUnitId!==after.ownerUnitId);
 const notifications: Omit<Notification,'id'|'createdAt'|'readAt'>[]=notify ? bookingHolders(r,d).map(recipientId=>({recipientId,type:'resource_changed',title:after?.status==='inactive'?'Resource deactivated':'Resource owning unit changed',body:`${r.name}. Your existing booking or shift remains confirmed.`,link:`/calendar/resources?mine=true`})) : [];
 return {audit,notifications};
}
