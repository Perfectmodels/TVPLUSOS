import { canAccessGuestStation, canAccessProductionModule, type GuestStation, type ProductionModule } from "@/lib/production";
import {canAccessAntennaDesk,type AntennaDesk} from "@/lib/antenna-access";
import {ROLE_DESKS} from "@/lib/role-desks";
import { ROLES } from "@/lib/roles";
import type { AppRole, RoleKey } from "@/lib/types";

export type NavigationItem = { href: string; label: string; module?: ProductionModule; adminOnly?: boolean; personnel?: boolean; team?: boolean; station?: GuestStation; desk?: AntennaDesk };
export type NavigationSection = { key: string; label: string; items: NavigationItem[] };
export function getNavigationSections(appRole: AppRole | null, roles: RoleKey[],denied:readonly ProductionModule[]=[]): NavigationSection[] {
  if (!appRole || appRole === "en_attente") return [];
  const sections: NavigationSection[] = [
    { key: "overview", label: "Vue générale", items: [
      { href: "/dashboard", label: "Tableau de bord" },
      { href: "/administration/actions", label: "Centre d’actions", adminOnly: true },
      { href: "/administration/centre-de-controle", label: "Centre de contrôle", adminOnly: true },
      { href: "/administration/activite", label: "Activités récentes", adminOnly: true },
      { href: "/administration/notifications", label: "Notifications", adminOnly: true },
    ] },
    { key: "redaction", label: "Rédaction", items: [
      { href: "/veille", label: "Veille éditoriale", module: "editorial" },
      { href: "/redaction/suivi", label: "Suivi rédaction & digital", module: "newsroom" },
      { href: "/redaction?tab=conferences", label: "Conférences de rédaction", module: "tasks" },
      { href: "/redaction?tab=decisions", label: "Décisions éditoriales", module: "tasks" },
      { href: "/administration/actions?filter=validations", label: "Validations en attente", adminOnly: true },
      { href: "/redaction/repertoire", label: "Répertoire éditorial", module: "tasks" },
    ] },
    { key: "production", label: "Production", items: [
      { href: "/production/supervision", label: "Supervision et alertes", module: "overview" },
      { href: "/redaction?tab=missions", label: "Missions et affectations", module: "tasks" },
      { href: "/production/edition", label: "Pipeline des sujets", module: "timeline" },
      { href: "/production/conducteurs", label: "Conducteurs d’émissions", module: "writing" },
    ] },
    { key: "antenne", label: "Antenne", items: [
      { href: "/production/public", label: "Messages du public et alertes info", module: "presenter", desk:"public" },
      { href: "/production/emissions", label: "Répertoire des émissions", module: "reports" },
      { href: "/production/regie", label: "Régie en direct", module: "presenter", desk:"regie" },
      { href: "/production/presentateur", label: "Studio présentateur", module: "presenter", desk:"presentateur" },
      { href: "/production/invites", label: "Parcours des intervenants", module: "guests" },
    ] },
    { key: "digital", label: "Digital", items: [
      { href: "/cms", label: "CMS éditorial", module: "cms" },
      { href: "/numerique", label: "Publications et calendrier", module: "digital" },
    ] },
    { key: "mediatheque", label: "Médiathèque", items: [{ href: "/archives", label: "Archives et droits", module: "archives" }] },
    { key: "collaborateurs", label: "Collaborateurs", items: [
      { href: "/collaborateurs", label: "Gestion du personnel", personnel: true },
      { href: "/administration/inscriptions", label: "Demandes d’inscription", adminOnly: true },
      { href: "/equipes", label: "Annuaire des équipes", team: true },
      { href: "/pointage", label: "Présences et disponibilités", team: true },

      ...ROLES.filter((role) => roles.includes(role.key)).map((role) => ({ href: `/roles/${role.key}`, label: `Espace ${role.label}` })),
    ] },
    { key: "rapports", label: "Rapports", items: [{ href: "/rapports", label: "Activité et performance", module: "reports" }, { href: "/rapports/journalistes", label: "Statistiques journalistes", module: "reports" }] },
    { key: "systeme", label: "Administration système", items: [
      { href: "/administration/systeme", label: "Configuration et services", adminOnly: true },
      { href: "/administration/emissions", label: "Catalogue des émissions", adminOnly: true },
      { href: "/administration/permissions", label: "Permissions personnalisées", adminOnly: true },
      { href: "/administration/roles", label: "Rôles personnalisés", adminOnly: true },
      { href: "/administration/organisations", label: "Organisations et médias", adminOnly: true },
      { href: "/administration/gateway", label: "TV+A Gateway", adminOnly: true },
      { href: "/administration/recherche", label: "Recherche globale", adminOnly: true },
    ] },
  ];
  return sections.map((section) => ({ ...section, items: section.items.filter((item) =>
    item.desk ? canAccessAntennaDesk(appRole,roles,item.desk,denied) : item.adminOnly ? appRole === "admin" : item.personnel ? appRole === "admin" || appRole === "rh" : item.module ? canAccessProductionModule(appRole, roles, item.module,denied) :
      item.station ? canAccessGuestStation(appRole, roles, item.station,denied) : item.team ? ["admin", "rh", "pointeur"].includes(appRole) || roles.length > 0 : true,
  ) })).filter((section) => section.items.length > 0);
}

export function isNavigationItemActive(href: string, pathname: string, tab: string | null): boolean {
  const [path, query] = href.split("?");
  if(path==="/production/conducteurs"&&pathname.startsWith(path+"/"))return true;
  if (path !== pathname) return false;
  if (path === "/redaction") return (new URLSearchParams(query).get("tab") ?? "conferences") === (tab ?? "conferences");
  return new URLSearchParams(query).get("filter") === tab;
}

export function getDeskNavigationSections(appRole:AppRole|null,roles:RoleKey[],denied:readonly ProductionModule[],scope:RoleKey|"administration"|"personnel"){
 if(!appRole||appRole==="en_attente")return [];
 if(scope==="administration"){
  if(appRole!=="admin")return [];
  return getNavigationSections(appRole,[],denied).map(s=>({...s,items:s.items.filter(i=>i.adminOnly||i.href==="/dashboard"||i.personnel||i.href==="/equipes"||i.href==="/pointage"||i.href==="/rapports")})).filter(s=>s.items.length);
 }
 if(scope==="personnel"){
  if(appRole!=="admin"&&appRole!=="rh"&&appRole!=="pointeur")return [];
  return getNavigationSections(appRole,[],denied).map(s=>({...s,items:s.items.filter(i=>i.href==="/dashboard"||i.href==="/equipes"||i.href==="/pointage"||i.personnel)})).filter(s=>s.items.length);
 }
 if(appRole!=="admin"&&!roles.includes(scope))return [];
 // Admin keeps its real privileges. For presentation of a specific desk, however,
 // evaluate only the selected function and never use the administrator bypass.
 const viewRole:AppRole=appRole==="admin"?"pointeur":appRole;
 const paths=new Set<string>(ROLE_DESKS[scope].slice(2));
 // Managers also need the core editorial tools and reports; others get their named desk.
 if(["directeur_information","redacteur_en_chef","chef_edition"].includes(scope)){
  for(const p of ["/veille","/redaction/suivi","/redaction?tab=conferences","/redaction?tab=decisions","/redaction?tab=missions","/redaction/repertoire","/production/edition","/production/conducteurs","/production/emissions","/rapports","/rapports/journalistes","/production/regie","/production/presentateur","/production/public","/production/invites","/numerique","/cms","/archives"])paths.add(p);
 }
 paths.add("/roles/"+scope);
 const sections=getNavigationSections(viewRole,[scope],denied).map(s=>({...s,items:s.items.filter(i=>paths.has(i.href))})).filter(s=>s.items.length);
 const stations:NavigationItem[]=(["accueil","maquillage","plateau"] as GuestStation[]).filter(st=>paths.has("/production/scanner/"+st)&&canAccessGuestStation(viewRole,[scope],st,denied)).map(st=>({href:"/production/scanner/"+st,label:"Scanner · "+st,station:st}));
 if(stations.length)sections.push({key:"poste",label:"Poste de contrôle",items:stations});
 return sections;
}
