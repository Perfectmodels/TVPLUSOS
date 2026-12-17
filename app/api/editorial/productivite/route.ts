import {NextResponse} from "next/server";
import {authorizeUser} from "@/lib/admin-api";
import {canManageEditorial} from "@/lib/editorial";
import {workDay,isWorkDate} from "@/lib/newsroom";
export const dynamic="force-dynamic";
const fail=(error:string,status=400)=>NextResponse.json({error},{status});
async function collect<T>(fn:(a:number,b:number)=>PromiseLike<{data:T[]|null,error:{message:string}|null}>){
 const all:T[]=[];for(let i=0;i<10000;i+=500){const r=await fn(i,i+499);if(r.error)throw Error(r.error.message);all.push(...(r.data??[]));if((r.data??[]).length<500)return all;}throw Error("Réduisez la période.");
}
type Event={item_id:string;stage:string;occurred_at:string;newsroom_items:{assigned_to:string|null;kind:string;channel:string}|null};
type Edition={id:string;presenter_name:string;air_date:string;workflow_state:string;production_subjects:{id:string;broadcast_at:string|null}[]};
type Profile={id:string;nom:string;role_metiers:string[]|null;role_metier:string|null};
export async function GET(request:Request){
 const a=await authorizeUser(request);if("response" in a)return a.response;
 if(a.appRole==='en_attente')return fail('Compte en attente.',403);
 const manager=a.appRole==="admin"||a.appRole==="rh"||canManageEditorial(a.appRole,a.roleMetiers);
 const jri=a.roleMetiers.some(r=>r==="journaliste"||r==="correspondant");
 if(!manager&&(!jri||a.deniedModules.includes("newsroom")))return fail("Accès non autorisé.",403);
 const p=new URL(request.url).searchParams, scope=p.get("scope")==="all";
 if(scope&&!manager)return fail("Accès réservé à l’administration.",403);
 const from=p.get("from")??workDay(),to=p.get("to")??workDay();
 if(!isWorkDate(from)||!isWorkDate(to)||from>to||Date.parse(to)-Date.parse(from)>30*86400000)return fail("Période de 31 jours maximum.");
 const start=from+"T00:00:00+01:00",end=new Date(Date.parse(to+"T00:00:00+01:00")+86400000).toISOString(),db=a.client;
 try{
  const events=await collect<Event>((l,h)=>{
   let q=db.from("newsroom_stage_events").select("item_id,stage,occurred_at,newsroom_items!inner(assigned_to,kind,channel)").in("stage",["publication","publie"]).eq("newsroom_items.kind","reportage").eq("newsroom_items.channel","antenne").gte("occurred_at",start).lt("occurred_at",end);
   if(!scope)q=q.eq("newsroom_items.assigned_to",a.userId);
   return q.order("id").range(l,h) as unknown as PromiseLike<{data:Event[]|null,error:{message:string}|null}>;
  });
  const profiles=await collect<Profile>((l,h)=>{
   let q=db.from("profiles").select("id,nom,role_metiers,role_metier").neq("role","en_attente");if(!scope)q=q.eq("id",a.userId);return q.order("id").range(l,h);
  });
  const reporters=profiles.filter(p=>[p.role_metier,...(p.role_metiers??[])].some(r=>r==="journaliste"||r==="correspondant")).map(p=>({id:p.id,name:p.nom,produced:new Set(events.filter(e=>e.stage==="publication"&&e.newsroom_items?.assigned_to===p.id).map(e=>e.item_id)).size,broadcast:new Set(events.filter(e=>e.stage==="publie"&&e.newsroom_items?.assigned_to===p.id).map(e=>e.item_id)).size}));
  const editions=scope?await collect<Edition>((l,h)=>db.from("production_conductors").select("id,presenter_name,air_date,workflow_state,production_subjects!inner(id,broadcast_at)").eq("workflow_state","clos").gte("production_subjects.broadcast_at",start).lt("production_subjects.broadcast_at",end).order("id").range(l,h) as unknown as PromiseLike<{data:Edition[]|null,error:{message:string}|null}>):[];
  const presenters=Array.from(new Set(editions.map(e=>e.presenter_name?.trim()||"Présentateur non renseigné"))).map(name=>({name,editions:new Set(editions.filter(e=>(e.presenter_name?.trim()||"Présentateur non renseigné")===name).map(e=>e.id)).size}));
  return NextResponse.json({reporters,presenters,from,to});
 }catch{return fail("Statistiques indisponibles. Vérifiez les données et migrations.",503);}
}
