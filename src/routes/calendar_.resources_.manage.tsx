import { createFileRoute } from '@tanstack/react-router';
import { FoundationShell } from '@/components/foundation/FoundationShell';
import { useHomeRole } from '@/prd03/HomeStateProvider';
import { ResourceManagePage } from '@/prd03/resources/ResourceManagePage';
export const Route=createFileRoute('/calendar_/resources_/manage')({
 head:()=>({meta:[{title:'Manage resources | Foundation'},{name:'description',content:'Manage resources for Summit Realty Group rooms, equipment and duty resources.'},{property:'og:title',content:'Manage resources | Foundation'},{property:'og:description',content:'Authorized resource management for Summit Realty Group.'},{property:'og:type',content:'website'},{name:'twitter:card',content:'summary'}]}),component:Page
});
function Page(){const [role,setRole]=useHomeRole();return <FoundationShell role={role} onRoleChange={setRole}><ResourceManagePage/></FoundationShell>;}
