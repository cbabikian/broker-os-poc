import { createFileRoute } from '@tanstack/react-router';
import { FoundationShell } from '@/components/foundation/FoundationShell';
import { useHomeRole } from '@/prd03/HomeStateProvider';
import { ResourceForm } from '@/prd03/resources/ResourceForm';
export const Route=createFileRoute('/calendar_/resources_/new')({
 head:()=>({meta:[{title:'New resource | Foundation'},{name:'description',content:'New resource for Summit Realty Group rooms, equipment and duty resources.'},{property:'og:title',content:'New resource | Foundation'},{property:'og:description',content:'Create a room, equipment or duty resource for Summit Realty Group.'},{property:'og:type',content:'website'},{name:'twitter:card',content:'summary'}]}),component:Page
});
function Page(){const [role,setRole]=useHomeRole();return <FoundationShell role={role} onRoleChange={setRole}><ResourceForm/></FoundationShell>;}
