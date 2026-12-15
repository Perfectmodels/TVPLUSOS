import {readCatalog} from "@/lib/show-catalog-server";
import { NextResponse } from "next/server";
import { authorizeProduction } from "@/lib/admin-api";
import type { Edition, GuestVisit, Reporter, Sequence, WorkItem, StageEvent } from "@/lib/operations-stats";
import { isWorkDate, workDay } from "@/lib/newsroom";
export const dynamic="force-dynamic";
const fail=(error:string,status=500)=>NextResponse.json({error},{status});
const PAGE=500;
async function collect<T>(query:(from:number,to:number)=>PromiseLike<{data:T[]|null;error:{message:string}|null}>){
  const rows:T[]=[];
  for(let from=0;from<10000;from+=PAGE){
    const r=await query(from,from+PAGE-1);
    if(r.error)throw new Error(r.error.message);
    rows.push(...(r.data??[]));
    if((r.data??[]).length<PAGE)return rows;
  }
  throw new Error("Périmètre supérieur à 10 000 lignes : réduisez la période.");
}
export async function GET(request:Request){
  const auth=await authorizeProduction(request,"reports",["writing","timeline","guests","newsroom"]);
  if("response" in auth)return auth.response;
  const params=new URL(request.url).searchParams;
  const from=params.get("from")??workDay(), to=params.get("to")??from;
  if(!isWorkDate(from)||!isWorkDate(to)||from>to||Date.parse(to)-Date.parse(from)>30*86400000)return fail("Choisissez une période de 31 jours maximum.",400);
  const db=auth.client;
  try{
    const [editions,guests,reporters,personnel,shows]=await Promise.all([
      collect<Edition>((a,b)=>db.from("production_conductors").select("id,name,air_date,show_id").gte("air_date",from).lte("air_date",to).is("archived_at",null).order("air_date",{ascending:false}).order("id").range(a,b)),
      collect<GuestVisit>((a,b)=>db.from("production_guests").select("id,name,show_name,air_date,stage").gte("air_date",from).lte("air_date",to).is("archived_at",null).order("id").range(a,b)),
      collect<Reporter>((a,b)=>db.from("profiles").select("id,nom,role_metier,role_metiers").neq("role","en_attente").order("id").range(a,b)),
      collect<{id:string;nom:string;role:string;fonctions_metier:string[];sujets_historiques:number|null}>((a,b)=>db.from("membres").select("id,nom,role,fonctions_metier,sujets_historiques").eq("statut","actif").order("id").range(a,b)),
      readCatalog(db),
    ]);
    const ids=editions.map(e=>e.id);
    const sequences=(await Promise.all(Array.from({length:Math.ceil(ids.length/100)},(_,i)=>collect<Sequence>((a,b)=>db.from("production_subjects").select("id,conductor_id,title,angle,subject_type,jri_id,responsible_member_id,responsible_name,workflow_state,broadcast_at,duration_seconds,actual_started_at,actual_ended_at,actual_duration_seconds,position,block_id,block_title").in("conductor_id",ids.slice(i*100,i*100+100)).is("archived_at",null).order("position").order("id").range(a,b))))).flat();
    const newsroom=await (async()=>{
      const work=await collect<WorkItem>((a,b)=>db.from("newsroom_items").select("id,title,assigned_to,conductor_id,stage,work_date,published_at").eq("kind","reportage").eq("channel","antenne").gte("work_date",from).lte("work_date",to).order("id").range(a,b));
      const ids=work.map(w=>w.id);
      const events=(await Promise.all(Array.from({length:Math.ceil(ids.length/100)},(_,i)=>collect<StageEvent>((a,b)=>db.from("newsroom_stage_events").select("item_id,stage,occurred_at").in("item_id",ids.slice(i*100,i*100+100)).order("id").range(a,b))))).flat();
      return {work,events,workUnavailable:false};
    })().catch(()=>({work:[],events:[],workUnavailable:true}));
    return NextResponse.json({editions,sequences,guests,reporters,personnel,shows,...newsroom});
  }catch(e){return fail(e instanceof Error?e.message:"Statistiques indisponibles.");}
}
