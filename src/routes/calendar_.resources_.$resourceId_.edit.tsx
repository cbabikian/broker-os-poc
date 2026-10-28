import { createFileRoute } from '@tanstack/react-router';
import { FoundationShell } from '@/components/foundation/FoundationShell';
import { useHomeRole } from '@/prd03/HomeStateProvider';
import { ResourceEditPage } from '@/prd03/resources/ResourceEditPage';
export const Route=createFileRoute('/calendar_/resources_/$resourceId_/edit')({
 validateSearch:(s:Record<string,unknown>):{tab?:'details'|'rules'}=>(s['tab']==='rules'||s['tab']==='details'?{tab:s['tab']}:{}),
 head:()=>({meta:[{title:'Edit resource | Foundation'},{name:'description',content:'Edit resource for Summit Realty Group rooms, equipment and duty resources.'},{property:'og:title',content:'Edit resource | Foundation'},{property:'og:description',content:'Update resource ownership, visibility, eligibility and rules for Summit Realty Group.'},{property:'og:type',content:'website'},{name:'twitter:card',content:'summary'}]}),component:Page
});
function Page(){const [role,setRole]=useHomeRole();const {resourceId}=Route.useParams();const {tab}=Route.useSearch();const navigate=Route.useNavigate();return <FoundationShell role={role} onRoleChange={setRole}><ResourceEditPage resourceId={resourceId} tab={tab??'details'} onTab={t=>{void navigate({search:{tab:t},replace:true});}}/></FoundationShell>;}
