import {NextResponse} from "next/server";
import {authorizeProduction} from "@/lib/admin-api";
import {readKind,sequenceFields} from "@/lib/rundown";
export const dynamic="force-dynamic";
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
export async function GET(request:Request){
 const auth=await authorizeProduction(request,"writing");if("response" in auth)return auth.response;
 const ids=[...new Set((new URL(request.url).searchParams.get("ids")||"").split(",").filter(Boolean))];
 if(!ids.length||ids.length>12||ids.some(id=>!uuid.test(id)))return NextResponse.json({error:"Sélection invalide."},{status:400});
 const valid=await auth.client.from("production_conductors").select("id").in("id",ids).is("archived_at",null);
 if(valid.error)return NextResponse.json({error:"Conducteurs indisponibles."},{status:503});
 const result=await Promise.all((valid.data??[]).map(async ({id})=>{
  const r=await auth.client.from("production_subjects").select("title,subject_type,duration_seconds,script,live_state").eq("conductor_id",id).is("archived_at",null).is("hidden_at",null).limit(1000);
  if(r.error||(r.data??[]).length>=1000)return null;
  const rows=r.data??[],scripts=rows.filter(s=>!!sequenceFields(readKind(s.title,s.subject_type)).scriptLabel);
  return [id,{sequences:rows.length,duration:rows.reduce((sum,s)=>sum+s.duration_seconds,0),scriptsRequired:scripts.length,scriptsReady:scripts.filter(s=>s.script?.trim()).length,live:rows.some(s=>s.live_state==="antenne"),done:rows.filter(s=>["termine","saute"].includes(s.live_state)).length}] as const;
 }));
 return NextResponse.json({summaries:Object.fromEntries(result.filter((r):r is NonNullable<typeof r>=>r!==null))},{headers:{"Cache-Control":"private, no-store"}});
}
