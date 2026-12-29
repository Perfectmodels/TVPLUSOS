import { canAccessGuestStation, canAccessProductionModule, type GuestStation, type ProductionModule } from "@/lib/production";
import { ROLES } from "@/lib/roles";
import type { AppRole, RoleKey } from "@/lib/types";

export type NavigationItem = { href: string; label: string; module?: ProductionModule; adminOnly?: boolean; personnel?: boolean; team?: boolean; station?: GuestStation; webPlanning?: 'edit' | 'direction' };
export type NavigationSection = { key: string; label: string; items: NavigationItem[] };
export function getNavigationSections(appRole: AppRole | null, roles: RoleKey[],denied:readonly ProductionModule[]=[]): NavigationSection[] {
  if (!appRole || appRole === "en_attente") return [];
  const sections: NavigationSection[] = [
    { key: "overview", label: "Activité et notifications", items: [
      { href: "/dashboard", label: "Tableau de bord" },
      { href: "/administration/actions", label: "Centre d’actions", adminOnly: true },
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
      { href: "/production/edition", label: "Suivi des sujets et montages", module: "timeline" },
      { href: "/production/conducteurs", label: "Conducteurs d’émissions", module: "writing" },
    ] },
    { key: "antenne", label: "Antenne", items: [
      { href: "/production/public", label: "Messages du public et alertes info", module: "presenter" },
      { href: "/production/emissions", label: "Répertoire des émissions", module: "reports" },
      { href: "/production/regie", label: "Régie en direct", module: "presenter" },
      { href: "/production/presentateur", label: "Studio présentateur et prompteur", module: "presenter" },
      { href: "/production/invites", label: "Invités et intervenants", module: "guests" },
    ] },
    { key: "digital", label: "Digital", items: [
      { href: "/cms", label: "Articles web et CMS", module: "cms" },
      { href: "/numerique/planning", label: "Planning quotidien Web", module: "digital", webPlanning: "edit" },
      { href: "/numerique", label: "Publications et calendrier", module: "digital" },
    ] },
    { key: "mediatheque", label: "Médiathèque", items: [{ href: "/archives", label: "Archives et droits", module: "archives" }] },
    { key: "pilot", label: "TV+ Pilot", items: [{href:"/pilot",label:"Gestion administrative et financière"}] },
    { key: "collaborateurs", label: "Collaborateurs", items: [
      { href: "/collaborateurs", label: "Gestion du personnel", personnel: true },
      { href: "/administration/inscriptions", label: "Demandes d’inscription", adminOnly: true },
      { href: "/equipes", label: "Annuaire des équipes", team: true },
      { href: "/pointage", label: "Présences et disponibilités", team: true },

      ...ROLES.filter((role) => roles.includes(role.key)).map((role) => ({ href: `/roles/${role.key}`, label: `Espace ${role.label}` })),
    ] },
    { key: "rapports", label: "Rapports", items: [{ href: "/rapports/web", label: "Bilans du service Web", module: "reports", webPlanning: "direction" }, { href: "/rapports", label: "Activité et performance", module: "reports" }, { href: "/rapports/journalistes", label: "Statistiques journalistes", module: "reports" }] },
    { key: "systeme", label: "Administration", items: [
      {href:"/collaborateurs?tab=accounts",label:"Collaborateurs et comptes",adminOnly:true},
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
    item.webPlanning && appRole !== "admin" && !(item.webPlanning === "edit" ? roles.some(r=>r==="community_manager"||r==="chef_service_web"||r==="redacteur_web") : roles.some(r=>r==="directeur_information"||r==="president_directeur_general")) ? false : item.adminOnly ? appRole === "admin" : item.personnel ? appRole === "admin" || appRole === "rh" || roles.includes("responsable_rh") : item.module ? canAccessProductionModule(appRole, roles, item.module,denied) :
      item.station ? canAccessGuestStation(appRole, roles, item.station,denied) : item.team ? ["admin", "rh", "pointeur"].includes(appRole) || roles.length > 0 : true,
  ) })).filter((section) => section.items.length > 0);
}

export function isNavigationItemActive(href: string, pathname: string, tab: string | null): boolean {
  const [path, query] = href.split("?");
  if(path==="/production/conducteurs"&&pathname.startsWith(path+"/"))return true;
  if (path !== pathname) return false;
  if(path==="/collaborateurs")return new URLSearchParams(query).get("tab")===tab;
  if (path === "/redaction") return (new URLSearchParams(query).get("tab") ?? "conferences") === (tab ?? "conferences");
  return new URLSearchParams(query).get("filter") === tab;
}
