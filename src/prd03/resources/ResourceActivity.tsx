import { useState } from 'react';
import { AuditTimeline } from '../calendar/AuditTimeline';
import { usePrd03Data } from '../store';
import { useActingActor } from '../HomeStateProvider';
import { mayConfigureResource } from './manage';
import { mayManageRoster } from './roster';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { Resource } from './types';
/** Resource audit plus self sign-up/release history for its slots; roster filter narrows to shift activity. */
export function ResourceActivity({resource}:{resource:Resource}) {
 const d=usePrd03Data(),a=useActingActor(),[filter,setFilter]=useState<'all'|'roster'>('all');
 if(!mayConfigureResource(a,resource).allowed && !mayManageRoster(a,resource)) return null;
 const entries=d.auditLog.filter(e=>(e.entityType==='resource'&&e.entityId===resource.id)||(e.entityType==='shift'&&e.entityId.startsWith(`${resource.id}|`)));
 const shown=filter==='roster'?entries.filter(e=>e.entityType==='shift'||e.action.startsWith('roster_')):entries;
 return <section aria-label="Resource activity" className="space-y-3 border-t border-border pt-5"><div className="flex items-center justify-between gap-3"><h2 className="font-semibold">Activity</h2>{resource.reservationType==='shift'&&<Tabs value={filter} onValueChange={v=>setFilter(v==='roster'?'roster':'all')}><TabsList><TabsTrigger value="all">All</TabsTrigger><TabsTrigger value="roster">Roster events</TabsTrigger></TabsList></Tabs>}</div><AuditTimeline entries={shown} people={d.people}/></section>;
}
