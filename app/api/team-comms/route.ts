import {NextResponse} from "next/server";
import {authorizeUser, type AdminContext} from "@/lib/admin-api";
import {canAccessProductionModule} from "@/lib/production";

export const dynamic="force-dynamic";
const reply=(value:unknown,status=200)=>NextResponse.json(value,{status,headers:{"Cache-Control":"private,no-store"}});
const fail=(error:string,status=400)=>reply({error},status);
const review=(a:AdminContext)=>canAccessProductionModule(a.appRole,a.roleMetiers,"overview",a.deniedModules);
const rooms=["general","terrain","studio","alert"];

export async function GET(request:Request){
 const a=await authorizeUser(request);
 if("response" in a)return a.response;
 const room=new URL(request.url).searchParams.get("room")||"";
 if(!rooms.includes(room))return fail("Salon inconnu.");
 const reviewer=review(a);
 let query=a.client.from("aos_comms").select("id,author,sender,created_at,body,title,edition,state").eq("room",room);
 if(room==="alert"){
   if(!reviewer)query=query.eq("author",a.userId);
   query=query.order("state");
 }
 const {data,error}=await query.order("created_at",{ascending:false}).limit(80);
 if(error)return fail("Lecture indisponible.",503);
 return reply({reviewer,items:room==="alert"?data:data.slice().reverse()});
}

export async function POST(request:Request){
 const a=await authorizeUser(request);
 if("response" in a)return a.response;
 const b=await request.json().catch(()=>null);
 if(!b)return fail("Saisie invalide.");
 if(b.decision){
   if(!review(a))return fail("Validation non autorisée.",403);
   if(!["send","reject"].includes(b.decision)||typeof b.id!=="string"||!/^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.test(b.id))return fail("Décision invalide.");
   const r=await a.client.rpc("aos_review_alert",{item:b.id,actor:a.userId,approved:b.decision==="send"});
   if(r.error)return fail("Validation indisponible.",503);
   return r.data?reply({ok:true}):fail("Alerte déjà traitée ou introuvable.",409);
 }
 const clean=(v:unknown)=>typeof v==="string"?v.trim():"";
 const room=clean(b.room),body=clean(b.body),title=room==="alert"?clean(b.title):"",edition=room==="alert"?clean(b.edition):"";
 if(!rooms.includes(room)||!body||body.length>800||title.length>120||edition.length>100||room==="alert"&&(!title||!edition))return fail("Vérifiez les champs du message.");
 const recent=await a.client.from("aos_comms").select("id",{count:"exact",head:true}).eq("author",a.userId).gte("created_at",new Date(Date.now()-60000).toISOString());
 if(recent.error)return fail("Service indisponible.",503);
 if((recent.count??0)>=30)return fail("Patientez avant de renvoyer un message.",429);
 const profile=await a.client.from("profiles").select("nom").eq("id",a.userId).single();
 if(profile.error)return fail("Profil indisponible.",503);
 const r=await a.client.from("aos_comms").insert({author:a.userId,sender:profile.data.nom||"Équipe TV+",room,body,title,edition});
 return r.error?fail("Envoi impossible.",503):reply({ok:true},201);
}