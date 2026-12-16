import {NextResponse} from "next/server";
import {authorizeWorkspace} from "@/lib/admin-api";
import {isRoleKey} from "@/lib/types";
import {canAccessProductionModule,type ProductionModule} from "@/lib/production";
import {WORKSPACES} from "@/lib/workspaces";
import {workDay} from "@/lib/newsroom";
export const dynamic="force-dynamic";
type Metric={key:string;label:string;value:number|null;hint:string;href?:string;taskType?:string};
type Count=PromiseLike<{count:number|null;error:unknown}>;
export async function GET(request:Request,{params}:{params:{roleKey:string}}){
 if(!isRoleKey(params.roleKey))return NextResponse.json({error:"Espace métier introuvable."},{status:404});
 const role=params.roleKey,auth=await authorizeWorkspace(request,role);if("response" in auth)return auth.response;
 const today=workDay(),start=new Date(today+"T00:00:00+01:00").toISOString(),end=new Date(Date.parse(start)+86400000).toISOString(),now=new Date().toISOString();
 const permitted=(module:ProductionModule)=>canAccessProductionModule(auth.appRole==="admin"?"pointeur":auth.appRole,[role],module,auth.deniedModules);
 const base=()=>auth.client.from("workspace_items").select("id",{count:"exact",head:true}).eq("role_key",role).is("archived_at",null);
 const metrics:Promise<Metric>[]=[];
 const add=(key:string,label:string,hint:string,query:Count,href?:string,taskType?:string)=>{metrics.push(Promise.resolve(query).then(r=>({key,label,hint,value:r.error?null:r.count,href,taskType})).catch(()=>({key,label,hint,value:null,href,taskType})))};
 add("open","Tâches ouvertes","Espace métier",base().neq("status","termine"));
 add("progress","En cours","Espace métier",base().eq("status","en_cours"));
 add("overdue","En retard","Échéance dépassée",base().neq("status","termine").lt("due_at",now));
 add("completed","Terminées","Espace métier",base().eq("status","termine"));
 for(const t of WORKSPACES[role].types)add("task:"+t.value,t.label,"Tâches non terminées",base().eq("type",t.value).neq("status","termine"),undefined,t.value);
 const manager=["directeur_information","redacteur_en_chef","chef_edition"].includes(role);
 const management=manager||role==="president_directeur_general";
 if(permitted("newsroom")&&["directeur_information","redacteur_en_chef","chef_edition","journaliste","correspondant","community_manager"].includes(role)){
  const newsroom=()=>{let q=auth.client.from("newsroom_items").select("id",{count:"exact",head:true}).eq("work_date",today);if(!manager)q=q.or("assigned_to.eq."+auth.userId+",proposed_by.eq."+auth.userId);if(role==="community_manager")q=q.eq("channel","digital");return q};
  const href="/redaction/suivi";
  if(manager)add("arbitrage","Propositions à arbitrer","Journée · rédaction",newsroom().eq("decision_status","a_arbitrer"),href);
  else add("proposed","Mes propositions","Journée · mes sujets",newsroom().eq("proposed_by",auth.userId),href);
  add("production",manager?"Sujets en production":"Mes sujets en production","Journée · suivi rédaction",newsroom().in("stage",["affecte","terrain","retour_terrain","montage","habillage"]),href);
  add("ready","Prêts à publier","Journée · suivi rédaction",newsroom().eq("stage","publication"),href);
  add("published","Publiés / présentés","Journée · suivi rédaction",newsroom().eq("stage","publie"),href);
 }
 if(management&&permitted("reports")||["presentateur","realisateur"].includes(role)&&permitted("presenter")){
  const editions=()=>auth.client.from("production_conductors").select("id",{count:"exact",head:true}).is("archived_at",null).eq("air_date",today);
  const href=role==="realisateur"?"/production/regie":permitted("writing")?"/production/conducteurs":permitted("reports")?"/production/emissions":"/production/presentateur";
  add("editions","Éditions du jour","Toutes éditions accessibles",editions(),href);
  add("preparation","Éditions à préparer","Journée · non clôturées",editions().in("workflow_state",["brouillon","en_construction","modifie","a_valider","valide"]),href);
  add("closed","Éditions clôturées","Journée",editions().eq("workflow_state","clos"),href);
 }
 if(["presentateur","realisateur","chef_edition"].includes(role)&&(permitted("presenter")||permitted("timeline"))){
  // The existing conductor API permits the antenna staff to read editions. Use only today's edition IDs.
  const editions=await auth.client.from("production_conductors").select("id").eq("air_date",today).is("archived_at",null).limit(1000);
  const href=role==="realisateur"?"/production/regie":"/production/presentateur";
  if(!editions.error&&(editions.data??[]).length<1000){
   const ids=(editions.data??[]).map(x=>x.id);
   const zero=Promise.resolve({count:0,error:null});
   const seq=()=>auth.client.from("production_subjects").select("id",{count:"exact",head:true}).is("archived_at",null).is("hidden_at",null).in("conductor_id",ids);
   add("live","Séquences à l’antenne","Journée",ids.length?seq().eq("live_state","antenne"):zero,href);
   add("next","Séquences à venir","Journée",ids.length?seq().in("live_state",["pret","en_attente"]):zero,href);
  }else{add("live","Séquences à l’antenne","Journée",Promise.resolve({count:null,error:true}),href);}
 }
 if(["maquilleuse","regie_son_image","secretariat","presentateur","chef_edition"].includes(role)&&permitted("guests")){
  const guests=()=>auth.client.from("production_guests").select("id",{count:"exact",head:true}).is("archived_at",null).eq("air_date",today);
  const href="/production/invites";
  add("guests","Invités prévus","Journée",guests(),href);
  if(role==="secretariat")add("arrival","Invités attendus","Avant accueil",guests().in("stage",["invite_sent","confirmed","qr_issued","en_route"]),href);
  if(role==="maquilleuse")add("makeup","À préparer en loge","Accueil / maquillage",guests().in("stage",["arrived","makeup_1","makeup_2"]),href);
  add("ready_guest","Prêts plateau","Journée",guests().eq("stage","ready"),href);
  if(role==="regie_son_image"||role==="presentateur")add("onstage","Sur le plateau","Journée",guests().eq("stage","on_stage"),href);
 }
 if(role==="community_manager"&&permitted("digital")){
  const pubs=()=>auth.client.from("editorial_publications").select("id",{count:"exact",head:true}).is("archived_at",null).eq("created_by",auth.userId);
  add("schedule","Mes publications programmées","Journée · calendrier",pubs().gte("scheduled_at",start).lt("scheduled_at",end),"/numerique");
  add("validation","À valider","Mes publications",pubs().eq("status","a_valider"),"/numerique");
  add("posted","Publiées aujourd’hui","Mes publications",pubs().gte("published_at",start).lt("published_at",end),"/numerique");
 }
 if(role==="documentaliste"&&permitted("archives")){
  const archives=()=>auth.client.from("editorial_archives").select("id",{count:"exact",head:true}).is("archived_at",null);
  add("archive_total","Archives disponibles","Catalogue actif",archives(),"/archives");
  add("indexed","Archives ajoutées aujourd’hui","Catalogue actif",archives().gte("created_at",start).lt("created_at",end),"/archives");
 }
 return NextResponse.json({date:today,generatedAt:now,metrics:await Promise.all(metrics)},{headers:{"Cache-Control":"private, no-store"}});
}
