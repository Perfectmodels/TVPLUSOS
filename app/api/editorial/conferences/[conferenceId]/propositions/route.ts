import { NextResponse } from "next/server";
import { authorizeProduction, type AdminContext } from "@/lib/admin-api";
import { canManageEditorial } from "@/lib/editorial";
import { normalizeRoleMetiers } from "@/lib/types";
import { workDay } from "@/lib/newsroom";
export const dynamic="force-dynamic";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const fail=(error:string,status=400)=>NextResponse.json({error},{status});
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);
const fields="id,title,proposal_angle,proposal_examples,proposed_by,proposed_at,decision_status,decision_at,stage,version";
type Context={params:{conferenceId:string}};
type ConferenceContext = {response:NextResponse}|{auth:AdminContext;conference:{id:string;starts_at:string;status:string};manager:boolean};
async function context(request:Request,id:string):Promise<ConferenceContext>{
  const auth=await authorizeProduction(request,"editorial",["tasks"]);
  if("response" in auth)return auth;
  if(!uuid.test(id))return {response:fail("Conférence introuvable.",404)};
  const {data:conference,error}=await auth.client.from("editorial_conferences").select("id,starts_at,status").eq("id",id).is("archived_at",null).maybeSingle();
  if(error)return {response:fail(error.message,500)};
  if(!conference)return {response:fail("Conférence introuvable.",404)};
  const manager=canManageEditorial(auth.appRole,auth.roleMetiers);
  if(!manager){
    const participant=await auth.client.from("editorial_conference_participants").select("profile_id").eq("conference_id",id).eq("profile_id",auth.userId).maybeSingle();
    if(participant.error)return {response:fail(participant.error.message,500)};
    if(!participant.data)return {response:fail("Vous ne participez pas à cette conférence.",403)};
  }
  return {auth,conference,manager};
}
export async function GET(request:Request,{params}:Context){
  const c=await context(request,params.conferenceId);
  if("response" in c)return c.response;
  const {auth,manager}=c;
  let query=auth.client.from("newsroom_items").select(fields).eq("conference_id",params.conferenceId).order("proposed_at").limit(501);
  if(!manager)query=query.eq("proposed_by",auth.userId);
  const result=await query;
  if(result.error)return fail("Propositions indisponibles. Vérifiez la migration 0026 : "+result.error.message,500);
  if((result.data??[]).length>500)return fail("Plus de 500 propositions : utilisez un rapport paginé.",422);
  return NextResponse.json({proposals:result.data??[]});
}
export async function POST(request:Request,{params}:Context){
  const c=await context(request,params.conferenceId);
  if("response" in c)return c.response;
  const {auth,conference,manager}=c;
  if(!["ouverte","en_cours"].includes(conference.status))return fail("Ouvrez la conférence avant de saisir les propositions.",409);
  const body:unknown=await request.json().catch(()=>null);
  if(!record(body)||Object.keys(body).some(k=>!["journalistId","title","angle","examples"].includes(k))||
    typeof body.journalistId!=="string"||!uuid.test(body.journalistId)||
    typeof body.title!=="string"||!body.title.trim()||body.title.trim().length>200||
    typeof body.angle!=="string"||body.angle.length>2000||
    typeof body.examples!=="string"||body.examples.length>4000)return fail("Vérifiez le journaliste, le titre, l’angle et les exemples.");
  if(!manager&&body.journalistId!==auth.userId)return fail("Vous ne pouvez proposer qu’en votre nom.",403);
  const [participant,profile]=await Promise.all([
    auth.client.from("editorial_conference_participants").select("attendance").eq("conference_id",conference.id).eq("profile_id",body.journalistId).maybeSingle(),
    auth.client.from("profiles").select("id,role_metiers,role_metier").eq("id",body.journalistId).neq("role","en_attente").maybeSingle(),
  ]);
  if(participant.error||profile.error)return fail(participant.error?.message??profile.error?.message??"Profil indisponible.",500);
  if(participant.data?.attendance!=="present")return fail("Le journaliste doit être pointé présent.",409);
  if(!profile.data||!normalizeRoleMetiers(profile.data.role_metiers,profile.data.role_metier).some(r=>r==="journaliste"||r==="correspondant"))return fail("Sélectionnez un journaliste ou correspondant actif.");
  const {data,error}=await auth.client.from("newsroom_items").insert({
    title:body.title.trim(),kind:"reportage",channel:"antenne",work_date:workDay(new Date(conference.starts_at)),
    conference_id:conference.id,proposed_by:body.journalistId,updated_by:auth.userId,
    proposal_angle:body.angle.trim(),proposal_examples:body.examples.trim()
  }).select(fields).single();
  if(error)return fail(error.message,500);
  return NextResponse.json({proposal:data},{status:201});
}
export async function PATCH(request:Request,{params}:Context){
  const c=await context(request,params.conferenceId);
  if("response" in c)return c.response;
  const {auth,conference,manager}=c;
  if(!manager)return fail("Arbitrage réservé à la direction éditoriale.",403);
  if(!["ouverte","en_cours","cloturee"].includes(conference.status))return fail("Cette conférence ne peut pas être arbitrée.",409);
  const body:unknown=await request.json().catch(()=>null);
  if(!record(body)||Object.keys(body).some(k=>!["id","version","action"].includes(k))||typeof body.id!=="string"||!uuid.test(body.id)||!Number.isInteger(body.version)||!["validate","idea","reopen"].includes(String(body.action)))return fail("Arbitrage invalide.");
  const {data:item,error}=await auth.client.from("newsroom_items").select("id,stage,proposed_by,version,decision_status").eq("id",body.id).eq("conference_id",conference.id).maybeSingle();
  if(error)return fail(error.message,500);
  if(!item)return fail("Proposition introuvable.",404);
  if(item.stage!=="propose")return fail("Un reportage déjà en production ne peut pas être déclassé.",409);
  const update:Record<string,unknown>={updated_by:auth.userId};
  if(body.action==="validate"){update.stage="affecte";update.assigned_to=item.proposed_by;}
  else update.decision_status=body.action==="idea"?"idee":"a_arbitrer";
  const saved=await auth.client.from("newsroom_items").update(update).eq("id",item.id).eq("version",body.version).eq("stage","propose").select(fields).maybeSingle();
  if(saved.error)return fail(saved.error.message,500);
  if(!saved.data)return fail("Proposition modifiée par un autre utilisateur. Actualisez.",409);
  return NextResponse.json({proposal:saved.data});
}
