import {authorizeUser} from "@/lib/admin-api";
import {NextResponse} from "next/server";
import {pilotAccess} from "@/lib/pilot-access.js";
import {workDay} from "@/lib/newsroom";
import {PRODUCTION_MODULES,canAccessProductionModule,canControlLive,canAccessGuestStation} from "@/lib/production";
import {canManageEditorial,canManageDigital} from "@/lib/editorial";
import {receptionAccess} from "@/lib/reception-access";

export async function GET(request:Request){
 const auth=await authorizeUser(request);
 if("response" in auth)return auth.response;
 const {client,userId}=auth;
 const [profile,link,grants]=await Promise.all([
  client.from("profiles").select("id,nom,matricule,role,role_metier,role_metiers").eq("id",userId).single(),
  client.from("staff_account_links").select("member_id").eq("account_id",userId).maybeSingle(),
  client.from("tv_pilot_access").select("business_role").eq("account_id",userId)
 ]);
 const id=link.data?.member_id;
 const [entry,member]=id?await Promise.all([client.from("pointages").select("arrivee,depart").eq("jour",workDay()).eq("membre_id",id).maybeSingle(),client.from("membres").select("id,statut").eq("id",id).maybeSingle()]):[null,null];
 if(profile.error||link.error||entry?.error||member?.error||grants.error)return NextResponse.json({error:"Fiche indisponible."},{status:503});
 const modules=PRODUCTION_MODULES.filter(m=>canAccessProductionModule(auth.appRole,auth.roleMetiers,m,auth.deniedModules));
 const admin=auth.appRole==="admin", allowed=(m:typeof PRODUCTION_MODULES[number])=>admin||!auth.deniedModules.includes(m);
 const editable=canManageEditorial(auth.appRole,auth.roleMetiers)&&modules.includes("editorial")&&allowed("tasks");
 const planning=admin||allowed("digital")&&auth.roleMetiers.some(r=>r==="chef_service_web"||r==="redacteur_web"||r==="community_manager")||allowed("reports")&&auth.roleMetiers.some(r=>r==="president_directeur_general"||r==="directeur_information");
 const pilotRoles=pilotAccess(auth.appRole,auth.roleMetiers,member?.data?.statut!=="inactif"?member?.data?.id:null,(grants.data??[]).map(r=>r.business_role)).roles;
 const reception=await receptionAccess(auth).catch(()=>({read:false,write:false}));
 const guestStations=(["accueil","maquillage","plateau"] as const).filter(station=>canAccessGuestStation(auth.appRole,auth.roleMetiers,station,auth.deniedModules));
 const access={reception:reception.read,receptionWrite:reception.write,guestStations,pilotRoles,modules,denied:admin?[]:auth.deniedModules,manageEditorial:editable,manageMissions:editable&&allowed("writing")&&allowed("timeline"),manageDigital:modules.includes("digital")&&canManageDigital(auth.appRole,auth.roleMetiers),draftDigital:modules.includes("digital")&&(canManageDigital(auth.appRole,auth.roleMetiers)||auth.roleMetiers.includes("community_manager")),controlLive:canControlLive(auth.appRole,auth.roleMetiers)&&allowed("timeline"),planning,systeme:admin||auth.appRole==="rh"||auth.roleMetiers.includes("pole_innovation_tech"),direction:admin||auth.roleMetiers.some(r=>r==="president_directeur_general"||r==="directeur_information")};
 return NextResponse.json({...profile.data,professionalProfile:profile.data,id, ...entry?.data,access},{headers:{"Cache-Control":"private,no-store"}});
}

