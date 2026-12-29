import {getNavigationSections, type NavigationItem, type NavigationSection} from "./navigation";
import {ROLE_DESKS} from "./role-desks";
import {ROLES, ROLE_BY_KEY} from "./roles";
import {isRoleKey, type AppRole, type RoleKey} from "./types";
import {canAccessGuestStation, type GuestStation, type ProductionModule} from "./production";

export type DashboardOption = {href:string; label:string};
export function canOpenRole(appRole:AppRole|null, roles:readonly RoleKey[], role:RoleKey):boolean {
  return !!appRole && appRole!=="en_attente" && (appRole==="admin" || roles.includes(role));
}
export function dashboardOptions(appRole:AppRole|null, roles:readonly RoleKey[]):DashboardOption[] {
  if(!appRole || appRole==="en_attente") return [];
  return [
    ...(appRole==="admin"?[{href:"/dashboard",label:"Administration générale"}]:[]),
    ...(appRole==="admin"||appRole==="rh"||roles.includes("responsable_rh")?[{href:"/dashboard/rh",label:"Ressources humaines"}]:[]),
    ...(["admin","rh","pointeur"].includes(appRole)?[{href:"/dashboard/pointage",label:"Pointage"}]:[]),
    ...ROLES.filter(r=>canOpenRole(appRole,roles,r.key)).map(r=>({href:"/roles/"+r.key,label:r.key==="president_directeur_general"?"Direction générale":r.label})),
    {href:"/dashboard/activite",label:"Activité éditoriale"},
    {href:"/pilot",label:"TV+ Pilot · Gestion administrative"},
  ];
}
export function defaultDashboard(appRole:AppRole|null, roles:readonly RoleKey[], primary:RoleKey|null):string {
  if(appRole==="en_attente"||!appRole)return "/login";
  if(primary&&canOpenRole(appRole,roles,primary))return "/roles/"+primary;
  if(appRole==="admin")return "/dashboard";
  if(appRole==="rh" && !primary)return "/dashboard/rh";
  if(roles[0]&&canOpenRole(appRole,roles,roles[0]))return "/roles/"+roles[0];
  return "/dashboard/pointage";
}
export function roleFromPath(pathname:string):RoleKey|null {
  const match=/^\/roles\/([^/]+)\/?$/.exec(pathname);
  return match&&isRoleKey(match[1])?match[1]:null;
}
const STATIONS:GuestStation[]=["accueil","maquillage","plateau"];
const STATION_LABELS:Record<GuestStation,string>={accueil:"Scanner des arrivées",maquillage:"Scanner maquillage",plateau:"Scanner accès plateau"};

/** A role view is a presentation filter only. It never changes account claims or grants access. */
export function roleDashboardTools(appRole:AppRole|null, roles:readonly RoleKey[], role:RoleKey, denied:readonly ProductionModule[]=[]):NavigationItem[] {
  if(!canOpenRole(appRole,roles,role))return [];
  // Compute the role baseline even for admins, so the preview has the same menu as a colleague.
  const baseline=getNavigationSections(role==="responsable_rh"&&(appRole==="admin"||appRole==="rh")?"rh":"pointeur",[role],denied).flatMap(s=>s.items);
  const byHref=new Map(baseline.map(i=>[i.href,i]));
  if(role==="responsable_rh"&&(appRole==="admin"||appRole==="rh"))byHref.set("/dashboard/rh",{href:"/dashboard/rh",label:"Dossiers et présences RH",personnel:true});
  for(const station of STATIONS)if(canAccessGuestStation("pointeur",[role],station,denied)){
    const href="/production/scanner/"+station;
    byHref.set(href,{href,label:STATION_LABELS[station],station});
  }
  byHref.set("/roles/"+role+"#role-work-list",{href:"/roles/"+role+"#role-work-list",label:"Mes tâches métier",module:"tasks"});
  return ROLE_DESKS[role].slice(2).flatMap(href=>{const item=byHref.get(href);return item&&(!item.module||!denied.includes(item.module))?[item]:[]});
}

export function roleDashboardSections(appRole:AppRole|null, roles:readonly RoleKey[], role:RoleKey, denied:readonly ProductionModule[]=[]):NavigationSection[]{
  if(!canOpenRole(appRole,roles,role))return [];
  const tools=roleDashboardTools(appRole,roles,role,denied);
  return [
    {key:"overview",label:ROLE_BY_KEY[role].label,items:[{href:"/roles/"+role,label:"Tableau de bord"}]},
    ...(tools.length?[{key:"role-tools",label:"Outils de mon poste",items:tools}]:[]),
    {key:"common",label:"Mon compte",items:[{href:"/compte",label:"Mon profil"},{href:"/dashboard/pointage",label:"Pointage"},{href:"/pilot",label:"TV+ Pilot"}]},
  ];
}

/** Keep the selected dashboard while navigating its real tools (including detail pages). */
export function dashboardOwnsPath(role:RoleKey,pathname:string,tools:readonly NavigationItem[]):boolean {
  if(pathname==="/roles/"+role||pathname==="/pilot")return true;
  return tools.some(({href})=>{const path=href.split("?")[0];return pathname===path||pathname.startsWith(path+"/")});
}
