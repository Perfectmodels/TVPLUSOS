import {authorizeProduction} from "@/lib/admin-api";
import {workDay} from "@/lib/newsroom";
import {NextResponse} from "next/server";

export async function GET(request:Request){
 const a=await authorizeProduction(request,"overview",["writing","timeline","guests","presenter"]);
 if("response" in a)return a.response;
 const days=Number(new URL(request.url).searchParams.get("days")||1);
 if(![1,7,30].includes(days))return NextResponse.json({error:"Durée invalide."},{status:400});
 const date=workDay(),since=workDay(new Date(Date.now()-(days-1)*86400000));
 const db=a.client;
 const [editions,reactions,attendance,guests]=await Promise.all([
  db.from("production_conductors").select("id,name,planned_start,air_date").eq("air_date",date).is("archived_at",null).order("planned_start"),
  db.from("production_public_messages").select("created_at",{count:"exact"}).gte("created_at",since+"T00:00:00+01:00").order("created_at",{ascending:false}).limit(1000),
  db.from("pointages").select("membre_id",{count:"exact",head:true}).eq("jour",date).not("arrivee","is",null).is("depart",null),
  db.from("production_guests").select("id",{count:"exact",head:true}).eq("air_date",date).is("archived_at",null).neq("stage","finished")
 ]);
 const ids=editions.data?.map(e=>e.id)??[];
 const rows=ids.length?await db.from("production_subjects").select("workflow_state,live_state,conductor_id").in("conductor_id",ids).is("archived_at",null).is("hidden_at",null):{data:[],error:null};
 if(editions.error||rows.error)return NextResponse.json({error:"Conducteurs indisponibles."},{status:503});
 const subjects=rows.data??[],live=subjects.find(s=>s.live_state==="antenne");
 const bins=Array<number>(days===1?12:days).fill(0);
 for(const m of reactions.data??[]){
  const d=new Date(m.created_at);
  const i=days===1?Math.floor(((d.getUTCHours()+1)%24)/2):(Date.parse(workDay(d))-Date.parse(since))/86400000;
  if(i>=0&&i<bins.length)bins[i]++;
 }
 return NextResponse.json({date,since,live:editions.data?.find(e=>e.id===live?.conductor_id)?.name,
 editions:editions.data,subjects:subjects.length,done:subjects.filter(s=>s.workflow_state==="diffuse").length,
 delivered:subjects.filter(s=>s.workflow_state==="livre").length,guests:guests.count,attendance:attendance.count,
 messages:reactions.count,bins:reactions.error||reactions.count!==reactions.data?.length?null:bins},{headers:{"Cache-Control":"private,no-store"}});
}
