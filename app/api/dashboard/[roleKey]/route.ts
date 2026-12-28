import {NextResponse} from "next/server";
import {authorizeWorkspace,isPersonalTaskAccess} from "@/lib/admin-api";
import {isRoleKey} from "@/lib/types";
import {canAccessProductionModule,type ProductionModule} from "@/lib/production";
import {WORKSPACES} from "@/lib/workspaces";
import {workDay} from "@/lib/newsroom";
import {stats} from "@/lib/web-planning";
export const dynamic="force-dynamic";
type Metric={key:string;label:string;value:number|null;hint:string;href?:string;taskType?:string};
type Count=PromiseLike<{count:number|null;error:unknown}>;
export async function GET(request:Request,{params}:{params:{roleKey:string}}){
 if(!isRoleKey(params.roleKey))return NextResponse.json({error:"Espace métier introuvable."},{status:404});
 const role=params.roleKey,auth=await authorizeWorkspace(request,role);if("response" in auth)return auth.response;
 const today=workDay(),start=new Date(today+"T00:00:00+01:00").toISOString(),end=new Date(Date.parse(start)+86400000).toISOString(),now=new Date().toISOString();
 const permitted=(module:ProductionModule)=>canAccessProductionModule("pointeur",[role],module,auth.deniedModules);
 const base=()=>{let q=auth.client.from("workspace_items").select("id",{count:"exact",head:true}).eq("role_key",role).is("archived_at",null);if(isPersonalTaskAccess(auth,role))q=q.or("assigned_to.eq."+auth.userId+",and(assigned_to.is.null,created_by.eq."+auth.userId+")");return q};
 const metrics:Promise<Metric>[]=[];
 const add=(key:string,label:string,hint:string,query:Count,href?:string,taskType?:string)=>{metrics.push(Promise.resolve(query).then(r=>({key,label,hint,value:r.error?null:r.count,href,taskType})).catch(()=>({key,label,hint,value:null,href,taskType})))};
 if(auth.appRole==="admin"||!auth.deniedModules.includes("tasks")){
 add("open","Tâches ouvertes","Espace métier",base().neq("status","termine"));
 add("progress","En cours","Espace métier",base().eq("status","en_cours"));
 add("overdue","En retard","Échéance dépassée",base().neq("status","termine").lt("due_at",now));
 add("completed","Terminées","Espace métier",base().eq("status","termine"));
 for(const t of WORKSPACES[role].types)add("task:"+t.value,t.label,"Tâches non terminées",base().eq("type",t.value).neq("status","termine"),undefined,t.value);
 }
 const manager=["directeur_information","redacteur_en_chef","chef_edition"].includes(role);
 const management=manager||role==="president_directeur_general"||role==="responsable_production";
 if(permitted("newsroom")&&["directeur_information","redacteur_en_chef","chef_edition","journaliste","correspondant","community_manager","redacteur_web","chef_service_web"].includes(role)){
  const newsroom=()=>{let q=auth.client.from("newsroom_items").select("id",{count:"exact",head:true}).eq("work_date",today);if(!manager&&role!=="chef_service_web")q=q.or("assigned_to.eq."+auth.userId+",proposed_by.eq."+auth.userId);if(["community_manager","chef_service_web","redacteur_web"].includes(role))q=q.eq("channel","digital");return q};
  const href="/redaction/suivi";
  if(manager||role==="chef_service_web")add("arbitrage","Propositions à arbitrer","Journée · rédaction",newsroom().eq("decision_status","a_arbitrer"),href);
  else add("proposed","Mes propositions","Journée · mes sujets",newsroom().eq("proposed_by",auth.userId),href);
  add("production",manager||role==="chef_service_web"?"Sujets en production":"Mes sujets en production","Journée · suivi rédaction",newsroom().in("stage",["affecte","terrain","retour_terrain","montage","habillage"]),href);
  add("ready","Prêts à publier","Journée · suivi rédaction",newsroom().eq("stage","publication"),href);
  add("published","Publiés / présentés","Journée · suivi rédaction",newsroom().eq("stage","publie"),href);
 }
 if(management&&permitted("reports")||["presentateur","realisateur"].includes(role)&&permitted("presenter")){
  const editions=()=>{let q=auth.client.from("production_conductors").select("id",{count:"exact",head:true}).is("archived_at",null).eq("air_date",today);if(role==="presentateur"&&auth.presentedIds!==undefined)q=q.in("id",auth.presentedIds.length?auth.presentedIds:["00000000-0000-0000-0000-000000000000"]);return q};
  const href=permitted("writing")?"/production/conducteurs":permitted("reports")?"/production/emissions":"/production/presentateur";
  add("editions","Éditions du jour","Toutes éditions accessibles",editions(),href);
  add("preparation","Éditions à préparer","Journée · non clôturées",editions().in("workflow_state",["brouillon","en_construction","modifie","a_valider","valide"]),href);
  add("closed","Éditions clôturées","Journée",editions().eq("workflow_state","clos"),href);
 }
 if(["presentateur","realisateur","chef_edition"].includes(role)&&(permitted("presenter")||permitted("timeline"))){
  // The existing conductor API permits the antenna staff to read editions. Use only today's edition IDs.
  const editions=await auth.client.from("production_conductors").select("id").eq("air_date",today).is("archived_at",null).limit(1000);
  const href=role==="realisateur"?"/production/regie":"/production/presentateur";
  if(!editions.error&&(editions.data??[]).length<1000){
   const ids=(editions.data??[]).map(x=>x.id).filter(id=>role!=="presentateur"||auth.presentedIds?.includes(id)!==false);
   const zero=Promise.resolve({count:0,error:null});
   const seq=()=>auth.client.from("production_subjects").select("id",{count:"exact",head:true}).is("archived_at",null).is("hidden_at",null).in("conductor_id",ids);
   add("live","Séquences à l’antenne","Journée",ids.length?seq().eq("live_state","antenne"):zero,href);
   add("next","Séquences à venir","Journée",ids.length?seq().in("live_state",["pret","en_attente"]):zero,href);
  }else{add("live","Séquences à l’antenne","Journée",Promise.resolve({count:null,error:true}),href);}
 }
 if(["maquilleuse","regie_son_image","secretariat","presentateur","chef_edition","responsable_production"].includes(role)&&permitted("guests")){
  const guests=()=>auth.client.from("production_guests").select("id",{count:"exact",head:true}).is("archived_at",null).eq("air_date",today);
  const href="/production/invites";
  add("guests","Invités prévus","Journée",guests(),href);
  if(role==="secretariat")add("arrival","Invités attendus","Avant accueil",guests().in("stage",["invite_sent","confirmed","qr_issued","en_route"]),href);
  if(role==="maquilleuse")add("makeup","À préparer en loge","Accueil / maquillage",guests().in("stage",["arrived","makeup_1","makeup_2"]),href);
  add("ready_guest","Prêts plateau","Journée",guests().eq("stage","ready"),href);
  if(role==="regie_son_image"||role==="presentateur")add("onstage","Sur le plateau","Journée",guests().eq("stage","on_stage"),href);
 }
 if(["community_manager","chef_service_web"].includes(role)&&permitted("digital")){
  const pubs=()=>{let q=auth.client.from("editorial_publications").select("id",{count:"exact",head:true}).is("archived_at",null);if(role==="community_manager")q=q.eq("created_by",auth.userId);return q};
  add("schedule",role==="chef_service_web"?"Publications programmées":"Mes publications programmées","Journée · calendrier",pubs().gte("scheduled_at",start).lt("scheduled_at",end),"/numerique");
  add("validation","À valider","Mes publications",pubs().eq("status","a_valider"),"/numerique");
  add("posted","Publiées aujourd’hui","Mes publications",pubs().gte("published_at",start).lt("published_at",end),"/numerique");
 }
 if(["chef_service_web","redacteur_web"].includes(role)&&permitted("cms")){
  const cms=()=>{let q=auth.client.from("cms_contents").select("id",{count:"exact",head:true}).is("archived_at",null).eq("content_type","article");if(role==="redacteur_web")q=q.eq("author_id",auth.userId);return q};
  add("drafts","Articles en rédaction","Articles non archivés",cms().in("status",["brouillon","en_redaction","refusee"]),"/cms");
  add("review","Articles à valider","File de validation",cms().eq("status","a_valider"),"/cms");
  add("article_published","Articles publiés aujourd’hui","Journée",cms().gte("published_at",start).lt("published_at",end),"/cms");
 }
 if(["chef_service_web","community_manager","redacteur_web"].includes(role)&&permitted("digital")){
  const web=await auth.client.from("web_daily_plans").select("entries").eq("date",today).maybeSingle();
  if(role==="chef_service_web"){
   const summary=web.error?null:stats(web.data?.entries??{});
   for(const [key,label] of [["received","Contenus reçus"],["complete","Diffusions intégrales"],["remaining","Restants"],["blocked","Bloqués"]] as const)metrics.push(Promise.resolve({key:"web:"+key,label,value:summary?.[key]??null,hint:"Planning quotidien",href:"/numerique/planning"}));
  }
 }
 if(role==="responsable_rh"&&(auth.appRole==="admin"||auth.appRole==="rh")){
  const people=()=>auth.client.from("membres").select("id",{count:"exact",head:true});
  for(const [value,label] of [["actif","Collaborateurs actifs"],["conge","En congé"],["inactif","Inactifs"]])add("rh:"+value,label,"Personnel",people().eq("statut",value),"/collaborateurs");
  add("rh:arrival","Arrivées enregistrées","Registre du jour",auth.client.from("pointages").select("membre_id",{count:"exact",head:true}).eq("jour",today).not("arrivee","is",null),"/pointage");
 }
 if(role==="president_directeur_general"||role==="directeur_information"){
  if(permitted("reports"))add("web_reports","Bilans Web transmis","Journée",auth.client.from("web_daily_reports").select("id",{count:"exact",head:true}).eq("date",today),"/rapports/web");
 }
 if(role==="responsable_production"&&permitted("timeline")){
  const conductors=await auth.client.from("production_conductors").select("id").eq("air_date",today).is("archived_at",null).limit(1000);
  const ids=(conductors.data??[]).map(x=>x.id);
  if(conductors.error||ids.length>=1000)metrics.push(Promise.resolve({key:"pending_media",label:"Séquences à livrer",value:null,hint:"Éditions du jour"}));
  else add("pending_media","Séquences à livrer","Éditions du jour",ids.length?auth.client.from("production_subjects").select("id",{count:"exact",head:true}).in("conductor_id",ids).is("archived_at",null).is("hidden_at",null).not("workflow_state","in","(livre,diffuse)"):Promise.resolve({count:0,error:null}),"/production/edition");
 }
 if(role==="documentaliste"&&permitted("archives")){
  const archives=()=>auth.client.from("editorial_archives").select("id",{count:"exact",head:true}).is("archived_at",null);
  add("archive_total","Archives disponibles","Catalogue actif",archives(),"/archives");
  add("indexed","Archives ajoutées aujourd’hui","Catalogue actif",archives().gte("created_at",start).lt("created_at",end),"/archives");
 }
 return NextResponse.json({date:today,generatedAt:now,metrics:await Promise.all(metrics)},{headers:{"Cache-Control":"private, no-store"}});
}
