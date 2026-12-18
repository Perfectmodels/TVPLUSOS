import {NextResponse} from "next/server";
import {withActionFeedback} from "@/lib/server-action-feedback";
import {authorizeProduction} from "@/lib/admin-api";
import {canManageEditorial} from "@/lib/editorial";
import {workDay,isWorkDate,nextStage,type NewsroomItem} from "@/lib/newsroom";
export const dynamic="force-dynamic";
const fail=(error:string,status=400)=>NextResponse.json({error},{status});
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const fields="id,title,proposal_angle,proposal_examples,decision_status,decision_at,stage,version,assigned_to,proposed_by,work_date,proposed_at,conference_id,kind,channel,published_at,published_url";
const tomorrow=()=>workDay(new Date(Date.now()+86400000));
async function access(request:Request):Promise<({response:NextResponse}|(import('@/lib/admin-api').AdminContext & {manager:boolean;reporter:boolean}))>{
 const a=await authorizeProduction(request,"newsroom");if("response" in a)return a;
 const manager=canManageEditorial(a.appRole,a.roleMetiers);
 const reporter=a.roleMetiers.some(r=>r==="journaliste"||r==="correspondant");
 if(!manager&&!reporter)return {response:fail("Accès réservé à la rédaction.",403)};
 return {...a,manager,reporter};
}
export async function GET(request:Request){
 const a=await access(request);if("response" in a)return a.response;
 const inbox=new URL(request.url).searchParams.get("inbox")==="1";
 if(inbox&&!a.manager)return fail("Accès réservé à la rédaction.",403);
 const db=a.client,today=workDay();
 if(inbox){
  const result=await db.from("newsroom_field_messages").select("id,item_id,author_id,body,kind,created_at,newsroom_items(title,proposal_angle,assigned_to,version,stage),profiles(nom)").order("created_at",{ascending:false}).limit(100);
  if(result.error)return fail("Messages terrain indisponibles. Vérifiez la migration JRI.",503);
  return NextResponse.json({messages:result.data??[]});
 }
 const q=db.from("newsroom_items").select(fields).eq("channel","antenne").eq("kind","reportage").or("proposed_by.eq."+a.userId+",assigned_to.eq."+a.userId).or("stage.neq.publie,work_date.gte."+today.slice(0,7)+"-01").order("work_date",{ascending:false}).order("id").limit(501);
 const result=await q;
 if(result.error)return fail("Sujets indisponibles.",503);
 if((result.data??[]).length>500)return fail("Trop de sujets actifs : contactez la rédaction.",422);
 const ids=(result.data??[]).map(r=>r.id);
 const messages=ids.length?await db.from("newsroom_field_messages").select("id,item_id,author_id,body,kind,created_at").in("item_id",ids).order("created_at",{ascending:false}).limit(300):{data:[],error:null};
 return NextResponse.json({items:result.data??[],messages:messages.data??[],messagesUnavailable:!!messages.error,userId:a.userId,today,tomorrow:tomorrow()});
}
async function mutate(request:Request){
 const a=await access(request);if("response" in a)return a.response;
 const b=await request.json().catch(()=>null);
 if(!b||typeof b!=="object")return fail("Requête invalide.");
 if(b.action==="propose"){
  if(!a.reporter)return fail("Seuls les JRI et correspondants peuvent soumettre en leur nom.",403);
  if(!isWorkDate(b.date)||![workDay(),tomorrow()].includes(b.date)||typeof b.title!=="string"||!b.title.trim()||b.title.trim().length>200||typeof b.angle!=="string"||!b.angle.trim()||b.angle.length>2000)return fail("Renseignez le sujet, son angle et la date de conférence.");
  const r=await a.client.from("newsroom_items").insert({title:b.title.trim(),proposal_angle:b.angle.trim(),proposal_examples:"",kind:"reportage",channel:"antenne",work_date:b.date,proposed_by:a.userId,updated_by:a.userId}).select("id").single();
  return r.error?fail("Proposition non enregistrée.",503):NextResponse.json({item:r.data},{status:201});
 }
 if(typeof b.id!=="string"||!uuid.test(b.id))return fail("Sujet invalide.");
 const r=await a.client.from("newsroom_items").select(fields).eq("id",b.id).eq("kind","reportage").eq("channel","antenne").maybeSingle();
 if(r.error||!r.data)return fail("Sujet indisponible.",404);
 const item=r.data;
 if(b.action==="message"){
  if(!a.manager&&item.assigned_to!==a.userId)return fail("Ce reportage ne vous est pas affecté.",403);
  if(item.stage==="propose"||item.stage==="publie")return fail("Ce reportage n’est pas en production.",409);
  if(typeof b.body!=="string"||!b.body.trim()||b.body.length>2000||!(a.manager?["reponse","information"]:["angle","incident","information"]).includes(b.kind))return fail("Message invalide.");
  const m=await a.client.from("newsroom_field_messages").insert({item_id:item.id,author_id:a.userId,body:b.body.trim(),kind:b.kind}).select("id").single();
  return m.error?fail("Message non transmis.",503):NextResponse.json({message:m.data},{status:201});
 }
 if(b.action==="angle"){
  if(!a.manager)return fail("La rédaction valide les modifications d’angle.",403);
  if(item.stage==="propose"||item.stage==="publie"||typeof b.angle!=="string"||!b.angle.trim()||b.angle.length>2000||!Number.isInteger(b.version))return fail("Angle invalide.");
  const save=await a.client.from("newsroom_items").update({proposal_angle:b.angle.trim(),updated_by:a.userId}).eq("id",item.id).eq("version",b.version).select("id").maybeSingle();
  return save.error||!save.data?fail("Modification non enregistrée. Actualisez.",409):NextResponse.json({item:save.data});
 }
 if(b.action!=="advance"||item.assigned_to!==a.userId||!Number.isInteger(b.version))return fail("Action non autorisée.",403);
 const next=nextStage(item as NewsroomItem);
 if(!next||next==="affecte"||next==="publie")return fail("La rédaction confirme la diffusion.",409);
 const save=await a.client.from("newsroom_items").update({stage:next,updated_by:a.userId}).eq("id",item.id).eq("version",b.version).select("id").maybeSingle();
 return save.error||!save.data?fail("Étape non enregistrée. Actualisez.",409):NextResponse.json({item:save.data});
}

export const POST=withActionFeedback(mutate,(input)=>{switch(input.action){case "propose":return {kind:"success",title:"Proposition transmise",description:"La rédaction pourra l’examiner lors de la conférence."};case "message":return {kind:"success",title:input.kind==="reponse"?"Réponse transmise":"Message transmis à la rédaction",description:"Votre échange est enregistré avec le reportage."};case "angle":return {kind:"success",title:"Angle éditorial actualisé",description:"Le JRI retrouve la nouvelle consigne dans son espace."};case "advance":return {kind:"success",title:"Avancement enregistré",description:"L’étape est horodatée par le serveur."};default:return "Action enregistrée";}});
