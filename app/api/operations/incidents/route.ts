import {NextResponse} from "next/server";
import {authorizeProduction} from "@/lib/admin-api";
import {canAccessProductionModule} from "@/lib/production";
import {INCIDENT_TYPES,SEVERITIES,INCIDENT_STATUSES,isMember,isRecord,isUuid,canTransitionIncident,isSensitiveIncident} from "@/lib/operational-continuity";
import {withActionFeedback} from "@/lib/server-action-feedback";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"private,no-store"};
const fail=(error:string,status=400)=>NextResponse.json({error},{status,headers});
const fields="id,title,description,incident_type,severity,status,reported_by,owner_id,resolution,consequences,resolved_at,closed_at,created_at,updated_at";
const manager=(a: {appRole:Parameters<typeof canAccessProductionModule>[0];roleMetiers:Parameters<typeof canAccessProductionModule>[1];deniedModules:Parameters<typeof canAccessProductionModule>[3]})=>canAccessProductionModule(a.appRole,a.roleMetiers,"overview",a.deniedModules);
export async function GET(request:Request){
 const a=await authorizeProduction(request,"tasks");if("response" in a)return a.response;
 const canManage=manager(a);
 let q=a.client.from("os_incidents").select(fields,{count:"exact"}).order("created_at",{ascending:false}).limit(100);
 if(!canManage)q=q.eq("reported_by",a.userId);
 else if(a.appRole!=="admin")q=q.or("incident_type.not.in.(securite,donnees),reported_by.eq."+a.userId);
 const status=new URL(request.url).searchParams.get("status");
 if(status&&status!=="all"){if(!isMember(INCIDENT_STATUSES,status))return fail("Statut invalide.");q=q.eq("status",status);}
 const r=await q;if(r.error)return fail("Registre des incidents indisponible. Vérifiez le schéma installé.",503);
 return NextResponse.json({incidents:r.data??[],total:r.count,canManage,isAdmin:a.appRole==="admin"},{headers});
}
async function create(request:Request){
 const a=await authorizeProduction(request,"tasks");if("response" in a)return a.response;
 const b:unknown=await request.json().catch(()=>null);
 if(!isRecord(b)||typeof b.title!=="string"||!b.title.trim()||b.title.trim().length>240||typeof b.description!=="string"||!b.description.trim()||b.description.length>4000||!isMember(INCIDENT_TYPES,b.type)||!isMember(SEVERITIES,b.severity)||typeof b.consequences!=="string"||b.consequences.length>2000)return fail("Renseignez un titre, une description, un type et une gravité valides.");
 const r=await a.client.from("os_incidents").insert({title:b.title.trim(),description:b.description.trim(),incident_type:b.type,severity:b.severity,consequences:b.consequences.trim(),reported_by:a.userId}).select(fields).single();
 if(r.error||!r.data)return fail("Enregistrement non confirmé. Actualisez avant de réessayer.",503);
 let alertWarning=false;
 if(b.severity==="critique"){
  const admins=await a.client.from("profiles").select("id").eq("role","admin");
  if(admins.error)alertWarning=true;
  else {const recipients=(admins.data??[]).filter(u=>u.id!==a.userId);if(recipients.length){const n=await a.client.from("editorial_notifications").insert(recipients.map(u=>({user_id:u.id,notification_type:"system",entity_type:"system",entity_id:r.data.id,title:"Incident critique signalé",message:"Consultez le registre des incidents. Aucun détail sensible dans cette notification.",created_by:a.userId})));alertWarning=!!n.error;}}
 }
 return NextResponse.json({incident:r.data,alertWarning},{status:201,headers});
}
async function update(request:Request){
 const a=await authorizeProduction(request,"tasks");if("response" in a)return a.response;
 if(!manager(a))return fail("Traitement réservé aux responsables habilités.",403);
 const b:unknown=await request.json().catch(()=>null);
 if(!isRecord(b)||!isUuid(b.id)||typeof b.expected!=="string"||!Number.isFinite(Date.parse(b.expected))||!isMember(INCIDENT_STATUSES,b.status)||typeof b.resolution!=="string"||b.resolution.length>4000)return fail("Modification invalide.");
 const old=await a.client.from("os_incidents").select(fields).eq("id",b.id).maybeSingle();
 if(old.error)return fail("Incident indisponible.",503);
 if(!old.data|| (isSensitiveIncident(old.data.incident_type)&&a.appRole!=="admin"))return fail("Incident introuvable ou réservé.",404);
 if(old.data.updated_at!==b.expected||!canTransitionIncident(old.data.status,b.status,b.resolution))return fail("Transition impossible ou incident modifié. Actualisez ; une résolution est obligatoire avant clôture.",409);
 const now=new Date().toISOString();
 const changes:Record<string,unknown>={status:b.status,updated_at:now};
 if(b.status==="assigne")changes.owner_id=a.userId;
 if(b.status==="resolu"){changes.resolution=b.resolution.trim();changes.resolved_at=now;}
 if(b.status==="clos")changes.closed_at=now;
 if(b.status==="reouvert"){changes.closed_at=null;changes.resolved_at=null;}
 const r=await a.client.from("os_incidents").update(changes).eq("id",b.id).eq("updated_at",b.expected).eq("status",old.data.status).select(fields).maybeSingle();
 if(r.error)return fail("Modification non confirmée.",503);
 if(!r.data)return fail("Incident modifié par un autre utilisateur.",409);
 return NextResponse.json({incident:r.data},{headers});
}
export const POST=withActionFeedback(create,(_b,r)=>r.alertWarning?{kind:"warning",title:"Incident enregistré, alerte non confirmée"}:"Incident enregistré");
export const PATCH=withActionFeedback(update,()=>"Incident actualisé");
