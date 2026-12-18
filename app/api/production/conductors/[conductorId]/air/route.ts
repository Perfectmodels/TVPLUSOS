import {NextResponse} from "next/server";
import {authorizeProduction} from "@/lib/admin-api";
import {canControlLive,canAccessProductionModule} from "@/lib/production";
export const dynamic="force-dynamic";
const json=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private,no-store"}});
const fail=(error:string,status=400)=>json({error},status);
async function handle(req:Request,{params}:{params:{conductorId:string}}){
 const a=await authorizeProduction(req,"presenter");
 if("response" in a)return a.response;
 const id=params.conductorId;
 if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)||a.presentedIds&&!a.presentedIds.includes(id))return fail("Édition inaccessible.",403);
 const db=a.client;
 const edition=await db.from("production_conductors").select("id,name,workflow_state").eq("id",id).is("archived_at",null).maybeSingle();
 if(!edition.data)return fail("Édition indisponible.",404);
 const control=canControlLive(a.appRole,a.roleMetiers)&&canAccessProductionModule(a.appRole,a.roleMetiers,"timeline",a.deniedModules);
 const review=canAccessProductionModule(a.appRole,a.roleMetiers,"overview",a.deniedModules);
 if(req.method==="GET"){
   let pending=db.from("aos_comms").select("id,title,body,sender").eq("room","alert").eq("conductor_id",id).eq("state","pending");
   if(!review)pending=pending.eq("author",a.userId);
   const [mode,alerts,queue]=await Promise.all([
     db.from("aos_auto_air").select("enabled,fault").eq("conductor_id",id).maybeSingle(),
     db.from("production_alerts").select("id,title,detail,severity").eq("status","active").or("conductor_id.is.null,conductor_id.eq."+id).order("created_at",{ascending:false}).limit(40),
     pending.order("created_at",{ascending:false}).limit(30)
   ]);
   if(mode.error||alerts.error||queue.error)return fail("Suivi antenne indisponible.",503);
   return json({auto:!!mode.data?.enabled,fault:!!mode.data?.fault,alerts:alerts.data,pending:queue.data,control,review});
 }
 const b=await req.json().catch(()=>null);
 if(!b||["clos","archive"].includes(edition.data.workflow_state))return fail("Édition fermée ou saisie invalide.",409);
 if(typeof b.auto==="boolean"){
   if(!control)return fail("Commande réservée à la régie.",403);
   const r=await db.from("aos_auto_air").upsert({conductor_id:id,actor:a.userId,enabled:b.auto,fault:null});
   return r.error?fail("Réglage non confirmé.",503):json({ok:true});
 }
 const title=typeof b.title==="string"?b.title.trim():"";
 const body=typeof b.body==="string"?b.body.trim():"";
 if(!title||!body||title.length>120||body.length>800)return fail("Titre ou texte invalide.");
 if(review&&b.direct===true){
   const r=await db.from("production_alerts").insert({title,detail:body,severity:"urgent",created_by:a.userId,conductor_id:id});
   return r.error?fail("Envoi non confirmé.",503):json({ok:true});
 }
 const profile=await db.from("profiles").select("nom").eq("id",a.userId).single();
 if(profile.error)return fail("Profil inaccessible.",503);
 const r=await db.from("aos_comms").insert({room:"alert",title,body,edition:edition.data.name.slice(0,100),author:a.userId,sender:profile.data.nom||"Équipe",conductor_id:id});
 return r.error?fail("Proposition non confirmée.",503):json({ok:true});
}
export {handle as GET,handle as POST};
