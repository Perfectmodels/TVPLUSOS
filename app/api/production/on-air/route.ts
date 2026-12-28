import {NextResponse} from "next/server";
import {authorizeProduction,authorizeWorkspace} from "@/lib/admin-api";
import {canAccessProductionModule,type ProductionModule} from "@/lib/production";
import {isRoleKey,type RoleKey} from "@/lib/types";
import {responsibleMemberFor,ownsSubject} from "@/lib/staff-account";
import {workDay} from "@/lib/newsroom";
export const dynamic="force-dynamic";
const modules:Record<RoleKey,ProductionModule>={responsable_production:"overview",chef_service_web:"digital",redacteur_web:"cms",responsable_rh:"tasks",directeur_information:"overview",president_directeur_general:"reports",redacteur_en_chef:"writing",chef_edition:"writing",journaliste:"timeline",correspondant:"timeline",monteur:"tasks",realisateur:"presenter",community_manager:"digital",presentateur:"presenter",maquilleuse:"guests",regie_son_image:"guests",secretariat:"guests",juriste:"tasks",documentaliste:"archives",pole_innovation_tech:"tasks"};
const detailedRoles:RoleKey[]=["responsable_production","chef_service_web","directeur_information","president_directeur_general","redacteur_en_chef","chef_edition","realisateur","presentateur","community_manager","regie_son_image","journaliste","correspondant"];
const response=(data:object,status=200)=>NextResponse.json(data,{status,headers:{"Cache-Control":"private,no-store"}});
export async function GET(request:Request){
 const requested=new URL(request.url).searchParams.get("role");
 if(requested&&!isRoleKey(requested))return response({error:"Espace inconnu."},400);
 const role=isRoleKey(requested)?requested:null;
 const a=role?await authorizeWorkspace(request,role):await authorizeProduction(request,["timeline","presenter"]);
 if("response" in a)return a.response;
 if(role&&!canAccessProductionModule("pointeur",[role],modules[role],a.appRole==="admin"?[]:a.deniedModules))return response({error:"Accès à ce module refusé."},403);
 const reporter=role==="journaliste"||role==="correspondant"||(!role&&a.appRole!=="admin"&&a.roleMetiers.every(r=>r==="journaliste"||r==="correspondant"));
 const member=reporter?await responsibleMemberFor(a).catch(()=>null):null;
 const [live,standby]=await Promise.all([
  a.client.from("production_subjects").select("conductor_id,actual_started_at").eq("live_state","antenne").is("archived_at",null).is("hidden_at",null).not("conductor_id","is",null).order("actual_started_at",{ascending:false}).limit(20),
  a.client.from("production_conductors").select("id").eq("workflow_state","transfere_antenne").eq("air_date",workDay()).is("archived_at",null).order("updated_at",{ascending:false}).limit(12)
 ]);
 if(live.error||standby.error)return response({error:"Suivi antenne indisponible."},503);
 const ids=Array.from(new Set([...(live.data??[]).map(s=>s.conductor_id),...(standby.data??[]).map(s=>s.id)])).filter(id=>reporter||a.presentedIds?.includes(id)!==false);
 if(!ids.length)return response({editions:[],serverNow:Date.now()});
 const [editions,subjects]=await Promise.all([
  a.client.from("production_conductors").select("id,name,air_date,workflow_state,updated_at").in("id",ids).is("archived_at",null).not("workflow_state","in","(clos,archive)"),
  a.client.from("production_subjects").select("id,conductor_id,title,subject_type,position,duration_seconds,live_state,actual_started_at,responsible_member_id,jri_id").in("conductor_id",ids).is("archived_at",null).is("hidden_at",null).order("position").limit(1000)
 ]);
 if(editions.error||subjects.error)return response({error:"Suivi antenne indisponible."},503);
 const showDetails=!role||detailedRoles.includes(role);
 const result=ids.flatMap(id=>{
  const edition=editions.data?.find(e=>e.id===id);if(!edition)return [];
  const rows=(subjects.data??[]).filter(s=>s.conductor_id===id);
  const current=rows.find(s=>s.live_state==="antenne");
  const next=rows.find(s=>["en_attente","pret"].includes(s.live_state)&&(!current||s.position>current.position));
  if(!current&&!next)return [];
  const mine=reporter?rows.find(s=>["antenne","en_attente","pret"].includes(s.live_state)&&ownsSubject(s,a.userId,member)):undefined;
  const brief=(s:typeof current)=>s&&showDetails&&(!reporter||ownsSubject(s,a.userId,member))?{title:s.title,kind:s.subject_type,duration:s.duration_seconds,startedAt:s.actual_started_at}:null;
  return [{id:edition.id,name:edition.name,airDate:edition.air_date,live:!!current,current:brief(current),next:brief(next),assignment:brief(mine)}];
 });
 return response({editions:result,serverNow:Date.now()});
}
