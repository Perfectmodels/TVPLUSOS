import {NextResponse} from "next/server";
import {authorizeUser} from "@/lib/admin-api";
import {ATTENDANCE_ACTIONS,attendanceDate,attendanceUuid,object,positionInput} from "@/lib/attendance-input";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store"};
const reply=(data:unknown,status=200)=>NextResponse.json(data,{status,headers});
const fail=(error:string,status=400)=>reply({error},status);
const operationError=(error:{code?:string;message?:string}|null)=>error?.code==="42501"?fail("Habilitation ou identité non autorisée.",403):error?.code==="23514"||error?.code==="23505"?fail(error.message||"Pointage incompatible.",409):fail("Le serveur n’a pas confirmé l’opération.",503);
export async function GET(request:Request){
 const a=await authorizeUser(request);if("response" in a)return a.response;
 const day=attendanceDate(),q=new URL(request.url).searchParams,requested=q.get("day")||day;
 if(!/^\d{4}-\d{2}-\d{2}$/.test(requested)||!Number.isFinite(Date.parse(requested+"T00:00:00Z"))||new Date(requested+"T00:00:00Z").toISOString().slice(0,10)!==requested||requested>day)return fail("Date invalide.");
 const [link,reception,site]=await Promise.all([
  a.client.from("staff_account_links").select("member_id").eq("account_id",a.userId).maybeSingle(),
  a.client.from("attendance_reception").select("enabled").eq("account_id",a.userId).maybeSingle(),
  a.client.from("attendance_site_config").select("radius_m,accuracy_m,updated_at").eq("id",1).maybeSingle()
 ]);
 if(link.error||reception.error||site.error)return fail("Registre de pointage en attente de raccordement.",503);
 const actorMember=link.data?.member_id?await a.client.from("membres").select("statut").eq("id",link.data.member_id).maybeSingle():{data:null,error:null};
 if(actorMember.error)return fail("Dossier du collaborateur indisponible.",503);
 const admin=a.appRole==="admin",canReception=!!reception.data?.enabled&&actorMember.data?.statut==="actif",canSupervise=admin||a.appRole==="rh"||a.roleMetiers.includes("president_directeur_general")||canReception;
 let peopleQuery=a.client.from("membres").select("id,nom,role,statut").order("nom").limit(1000);
 let pointsQuery=a.client.from("pointages").select("id,membre_id,jour,arrivee,depart");
 pointsQuery=requested===day?pointsQuery.or("jour.eq."+day+",and(arrivee.not.is.null,depart.is.null)"):pointsQuery.eq("jour",requested);
 if(!canSupervise){
  if(!link.data?.member_id)return reply({day,requested,siteConfigured:!!site.data,radius:50,person:null,rows:[],movements:[],events:[],permissions:{canReception,canSupervise,canConfigure:admin}});
  peopleQuery=peopleQuery.eq("id",link.data.member_id);pointsQuery=pointsQuery.eq("membre_id",link.data.member_id);
 }
 const [people,points]=await Promise.all([peopleQuery,pointsQuery.order("jour",{ascending:false}).limit(1000)]);
 if(people.error||points.error)return fail("Lecture du registre impossible.",503);
 const ids=(points.data||[]).map(r=>r.id);
 const [movements,events]=ids.length?await Promise.all([
  a.client.from("attendance_movements").select("id,pointage_id,reason,note,out_at,return_at,out_mode,return_mode,out_by,return_by").in("pointage_id",ids).order("out_at",{ascending:false}).limit(1000),
  a.client.from("attendance_events").select("id,pointage_id,member_id,action,occurred_at,actor_id,mode,distance_m,accuracy_m").in("pointage_id",ids).order("occurred_at",{ascending:false}).limit(1000)
 ]):[{data:[],error:null},{data:[],error:null}];
 if(movements.error||events.error)return fail("Historique des mouvements indisponible.",503);
 const actorIds=[...new Set((events.data||[]).map(e=>e.actor_id).filter(Boolean))];
 const actors=actorIds.length?await a.client.from("profiles").select("id,nom").in("id",actorIds):{data:[],error:null};
 if(actors.error)return fail("Journal des opérateurs indisponible.",503);
 const names=new Map((actors.data||[]).map(x=>[x.id,x.nom]));
 const rows=(people.data||[]).map(p=>({id:p.id,nom:p.nom,role:p.role,statut:p.statut,pointage:(points.data||[]).find(r=>r.membre_id===p.id&&r.arrivee&&!r.depart)||(points.data||[]).find(r=>r.membre_id===p.id&&r.jour===requested)||null}));
 let receptionAccounts:unknown[]=[];if(admin){
  const [profiles,links,grants]=await Promise.all([a.client.from("profiles").select("id,nom,role").neq("role","en_attente").limit(1000),a.client.from("staff_account_links").select("account_id,member_id").limit(1000),a.client.from("attendance_reception").select("account_id,enabled,updated_at").limit(1000)]);
  if(profiles.error||links.error||grants.error)return fail("Habilitations accueil indisponibles.",503);
  const linked=new Set((links.data||[]).map(x=>x.account_id));
  receptionAccounts=(profiles.data||[]).filter(x=>linked.has(x.id)).map(x=>({id:x.id,nom:x.nom,enabled:!!grants.data?.find(y=>y.account_id===x.id)?.enabled}));
 }
 return reply({day,requested,siteConfigured:!!site.data,radius:50,siteUpdatedAt:site.data?.updated_at,centerAccuracy:admin?site.data?.accuracy_m:undefined,permissions:{canReception,canSupervise,canConfigure:admin},person:rows.find(r=>r.id===link.data?.member_id)||null,rows,movements:movements.data||[],events:(events.data||[]).map(e=>({...e,actorName:names.get(e.actor_id)||"Compte professionnel"})),receptionAccounts});
}
export async function POST(request:Request){
 const a=await authorizeUser(request);if("response" in a)return a.response;
 const b=await request.json().catch(()=>null);if(!object(b))return fail("Saisie invalide.");
 if(b.action==="configure_site"){
  if(a.appRole!=="admin")return fail("Administration requise.",403);
  const pos=positionInput(b.position);if(!pos||b.confirmed!==true)return fail("Confirmez la position du site.");
  const r=await a.client.rpc("attendance_configure_site",{p_actor:a.userId,...pos});if(r.error||!r.data)return operationError(r.error);
  return reply({ok:true,radius:50,configured:true});
 }
 if(b.action==="grant_reception"){
  if(a.appRole!=="admin")return fail("Administration requise.",403);
  if(typeof b.accountId!=="string"||!attendanceUuid.test(b.accountId)||typeof b.enabled!=="boolean")return fail("Habilitation invalide.");
  const r=await a.client.rpc("attendance_set_reception",{p_actor:a.userId,p_account:b.accountId,p_enabled:b.enabled});if(r.error||r.data!==true)return operationError(r.error);
  return reply({ok:true});
 }
 if(!ATTENDANCE_ACTIONS.some(x=>x===b.action)||!["self","reception"].includes(String(b.mode)))return fail("Action de pointage invalide.");
 let memberId:string;
 const nullPos={p_lat:null,p_lon:null,p_accuracy:null,p_measured_at:null};
 let pos:ReturnType<typeof positionInput>|typeof nullPos=nullPos;
 if(b.mode==="self"){
  if(b.memberId!==undefined)return fail("Le pointage personnel utilise votre dossier lié.");
  const parsed=positionInput(b.position);if(!parsed)return fail("Position GPS valide requise.");
  const link=await a.client.from("staff_account_links").select("member_id").eq("account_id",a.userId).maybeSingle();
  if(link.error)return fail("Liaison personnel indisponible.",503);
  if(!link.data?.member_id)return fail("Votre compte n’est pas lié à un dossier du personnel.",403);
  memberId=link.data.member_id;pos=parsed;
 }else{
  if(typeof b.memberId!=="string"||!attendanceUuid.test(b.memberId)||b.position!==undefined)return fail("Collaborateur invalide.");
  memberId=b.memberId;
 }
 const reason=typeof b.reason==="string"?b.reason:null,note=typeof b.note==="string"?b.note:"";
 if(note.length>500)return fail("Observation trop longue.");
 const r=await a.client.rpc("attendance_record",{p_actor:a.userId,p_member:memberId,p_action:b.action,p_mode:b.mode,p_reason:reason,p_note:note,...pos});
 if(r.error||!r.data)return operationError(r.error);
 return reply(r.data,201);
}
