import {NextResponse} from "next/server";
import {authorizeUser,type AdminContext} from "@/lib/admin-api";
import {WEB_SLOTS,WEB_PLAN_VERSION,validDate,validateEntries,reportIssues,stats,validWebChanges} from "@/lib/web-planning";
export const dynamic="force-dynamic";
const fail=(error:string,status:number)=>NextResponse.json({error},{status});
function permissions(a:AdminContext){
 const admin=a.appRole==="admin";
 const supervisor=admin||(!a.deniedModules.includes("digital")&&a.roleMetiers.includes("chef_service_web"));
 const edit=supervisor||(!a.deniedModules.includes("digital")&&a.roleMetiers.some(r=>r==="community_manager"||r==="redacteur_web"));
 const direction=admin||(!a.deniedModules.includes("reports")&&a.roleMetiers.some(r=>r==="directeur_information"||r==="president_directeur_general"));
 return {edit,direction,supervisor};
}
const webMemberRoster=(a:AdminContext)=>a.client.from("membres").select("id,nom,role").eq("statut","actif").or("role.in.(chef_service_web,redacteur_web,community_manager),fonctions_metier.ov.{chef_service_web,redacteur_web,community_manager},nom.eq.Adraman MICOBOU").order("nom").limit(200);
const publicPlan="date,revision,entries,observations,updated_at,updated_by_name";
const publicReport="id,date,revision,entries,slots,observations,submitted_at,submitted_by_name";
async function name(a:AdminContext){
 const {data,error}=await a.client.from("profiles").select("nom").eq("id",a.userId).maybeSingle();
 if(error||!data)return null;return data.nom||"Compte TV+";
}
export async function GET(request:Request){
 const a=await authorizeUser(request);if("response" in a)return a.response;
 const {edit,direction,supervisor}=permissions(a); const url=new URL(request.url); const date=url.searchParams.get("date");
 const readOnly=url.searchParams.get("view")==="direction";
 if(readOnly?!direction:!edit)return fail("Accès réservé au service Web ou à la Direction selon cet espace.",403);
 if(!validDate(date))return fail("Date invalide.",400);
 const reports=await a.client.from("web_daily_reports").select(publicReport).eq("date",date).order("revision",{ascending:false}).limit(20);
 if(reports.error)return fail("Impossible de charger les bilans Web.",503);
 if(readOnly)return NextResponse.json({reports:reports.data??[]});
 const {data,error}=await a.client.from("web_daily_plans").select(publicPlan).eq("date",date).maybeSingle();
 if(error)return fail("Le registre Web est indisponible.",503);
 const roster=supervisor?await a.client.from("profiles").select("id,nom").neq("role","en_attente").overlaps("role_metiers",["chef_service_web","redacteur_web","community_manager"]).order("nom"):{data:[],error:null};
 if(roster.error)return fail("Liste des collaborateurs indisponible.",503);
 const staff=supervisor?await webMemberRoster(a):{data:[],error:null};
 if(staff.error)return fail("Dossiers du personnel indisponibles.",503);
 const links=supervisor&&(staff.data||[]).length?await a.client.from("staff_account_links").select("account_id,member_id").in("member_id",(staff.data||[]).map(r=>r.id)):{data:[],error:null};
 if(links.error)return fail("Liaisons du personnel indisponibles.",503);
 const accountSet=new Set((roster.data||[]).map(r=>r.id)),memberLinks=new Map((links.data||[]).map(r=>[r.member_id,r.account_id]));
 const staffRows=(staff.data||[]).map(r=>({id:r.id,nom:r.nom,memberId:r.id,accountId:accountSet.has(memberLinks.get(r.id)||"")?memberLinks.get(r.id):null}));
 const linkedAccounts=new Set(staffRows.map(r=>r.accountId).filter(Boolean));
 const options=[...staffRows,...(roster.data||[]).filter(r=>!linkedAccounts.has(r.id)).map(r=>({id:r.id,nom:r.nom,memberId:null,accountId:r.id}))];
 return NextResponse.json({plan:data??{date,revision:0,entries:{},observations:"",updated_at:null,updated_by_name:null},reports:reports.data??[],supervisor,userId:a.userId,roster:options});
}
export async function PUT(request:Request){
 const a=await authorizeUser(request);if("response" in a)return a.response;
 if(!permissions(a).edit)return fail("Modification réservée au service Web.",403);
 let b;try{b=await request.json()}catch{return fail("Requête invalide.",400)}
 if(!b||!validDate(b.date)||!Number.isInteger(b.revision)||b.revision<0||typeof b.observations!=="string"||b.observations.length>4000)return fail("Fiche invalide.",400);
 const entries=validateEntries(b.entries);if(!entries)return fail("Les données de diffusion sont invalides. Une diffusion publiée doit avoir été reçue.",400);
 const {supervisor}=permissions(a);
 const prev=await a.client.from("web_daily_plans").select("revision,entries,observations").eq("date",b.date).maybeSingle();
 if(prev.error)return fail("Registre Web indisponible.",503);
 if((prev.data?.revision??0)!==b.revision)return fail("La fiche a changé. Rechargez-la avant de continuer.",409);
 if(!validWebChanges(prev.data?.entries??{},entries,a.userId,supervisor)||(!supervisor&&b.observations!==(prev.data?.observations??"")))return fail("Vous ne pouvez modifier que les créneaux qui vous sont affectés.",403);
 if(supervisor){const ids=[...new Set(Object.values(entries).flatMap(e=>e.ownerId?[e.ownerId]:[]))];if(ids.length){const roster=await a.client.from("profiles").select("id").in("id",ids).neq("role","en_attente").overlaps("role_metiers",["chef_service_web","redacteur_web","community_manager"]);if(roster.error||roster.data?.length!==ids.length)return fail("Un collaborateur affecté n’est pas actif dans le service Web.",400);}}
 if(supervisor){const direct=Object.values(entries).filter(e=>e.ownerMemberId);if(direct.length){const staff=await webMemberRoster(a);if(staff.error)return fail("Dossiers du personnel indisponibles.",503);const names=new Map((staff.data||[]).map(p=>[p.id,p.nom]));const links=await a.client.from("staff_account_links").select("account_id,member_id").in("member_id",direct.map(e=>e.ownerMemberId!));if(links.error)return fail("Liaisons indisponibles.",503);const ids=new Map((links.data||[]).map(r=>[r.member_id,r.account_id]));for(const e of direct){const n=names.get(e.ownerMemberId!);if(!n||e.ownerId&&ids.get(e.ownerMemberId!)!==e.ownerId)return fail("Rattachement collaborateur invalide.",400);e.owner=n;}}}
 const actor=await name(a);if(!actor)return fail("Profil indisponible.",503);
 const changes={date:b.date,revision:b.revision+1,entries,template_version:WEB_PLAN_VERSION,observations:b.observations.trim(),updated_by:a.userId,updated_by_name:actor,updated_at:new Date().toISOString()};
 const q=b.revision===0?a.client.from("web_daily_plans").insert(changes):a.client.from("web_daily_plans").update(changes).eq("date",b.date).eq("revision",b.revision);
 const {data,error}=await q.select(publicPlan).maybeSingle();
 if(error?.code==="23505"||(!error&&!data))return fail("La fiche a été modifiée ailleurs. Rechargez-la avant de continuer.",409);
 if(error)return fail("Enregistrement impossible.",503);
 return NextResponse.json({plan:data});
}
export async function POST(request:Request){
 const a=await authorizeUser(request);if("response" in a)return a.response;
 if(!permissions(a).supervisor)return fail("Transmission réservée au chef du service Web.",403);
 let b;try{b=await request.json()}catch{return fail("Requête invalide.",400)}
 if(!b||!validDate(b.date)||!Number.isInteger(b.revision)||b.revision<1)return fail("Enregistrez d’abord le bilan.",400);
 const {data:plan,error}=await a.client.from("web_daily_plans").select(publicPlan).eq("date",b.date).eq("revision",b.revision).maybeSingle();
 if(error)return fail("Le registre Web est indisponible.",503);
 if(!plan)return fail("La fiche a changé. Rechargez avant de transmettre.",409);
 const entries=validateEntries(plan.entries);
 if(!entries)return fail("Le bilan contient des données invalides.",400);
 const issues=reportIssues(entries);if(issues.length)return fail("Indiquez un motif pour les contenus non reçus, non diffusés ou non applicables (lignes "+issues.join(", ")+").",400);
 const actor=await name(a);if(!actor)return fail("Profil indisponible.",503);
 const recipients=await a.client.from("profiles").select("id").neq("role","en_attente").overlaps("role_metiers",["directeur_information","president_directeur_general"]);
 if(recipients.error||!recipients.data?.length)return fail("Aucun destinataire Direction n’a pu être vérifié.",503);
 const ownerIds=[...new Set(Object.values(entries).flatMap(e=>e.ownerId?[e.ownerId]:[]))];
 const links=ownerIds.length?await a.client.from("staff_account_links").select("account_id,member_id").in("account_id",ownerIds):{data:[],error:null};
 if(links.error)return fail("Liaisons du personnel indisponibles.",503);
 const linkMap=new Map((links.data||[]).map(r=>[r.account_id,r.member_id]));
 const snapshot=Object.fromEntries(Object.entries(entries).map(([key,e])=>[key,{...e,personnel_member_id:e.ownerMemberId||(e.ownerId?linkMap.get(e.ownerId)||null:null)}]));
 const {data:report,error:writeError}=await a.client.from("web_daily_reports").insert({date:b.date,revision:b.revision,entries:snapshot,slots:WEB_SLOTS,observations:plan.observations,submitted_by:a.userId,submitted_by_name:actor}).select(publicReport).single();
 if(writeError?.code==="23505")return fail("Cette version du bilan a déjà été transmise.",409);
 if(writeError||!report)return fail("Transmission impossible.",503);
 const result=stats(entries);
 const targets=[...new Set(recipients.data.map(p=>p.id))].filter(id=>id!==a.userId);
 const notify=targets.length?await a.client.from("editorial_notifications").insert(targets.map(id=>({user_id:id,notification_type:"system",entity_type:"system",entity_id:report.id,title:"Bilan Web du "+b.date,message:`${result.complete}/${result.applicable} contenus entièrement diffusés. ${result.remaining} restant(s). Consultez Rapports > Bilans du service Web.`,created_by:a.userId}))):{error:null};

 return NextResponse.json({report,notificationSent:!notify.error},{status:201});
}
