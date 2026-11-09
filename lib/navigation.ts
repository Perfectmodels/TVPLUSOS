import { canAccessGuestStation, canAccessProductionModule, type GuestStation, type ProductionModule } from "@/lib/production";
import { ROLES } from "@/lib/roles";
import type { AppRole, RoleKey } from "@/lib/types";

export type NavigationItem = { href: string; label: string; module?: ProductionModule; adminOnly?: boolean; team?: boolean; station?: GuestStation };
export type NavigationSection = { key: string; label: string; items: NavigationItem[] };
export function getNavigationSections(appRole: AppRole | null, roles: RoleKey[]): NavigationSection[] {
  if (!appRole || appRole === "en_attente") return [];
  if (appRole !== "admin" && roles.length === 1 && roles[0] === "community_manager") return [
    { key: "overview", label: "Mon espace digital", items: [{ href: "/dashboard", label: "Centre de publication" }] },
    { key: "editorial", label: "Veille et rédaction", items: [{ href: "/veille", label: "Veille éditoriale", module: "editorial" }, { href: "/redaction", label: "Conférences et missions", module: "editorial" }] },
    { key: "digital", label: "Studio et calendrier", items: [{ href: "/numerique", label: "Préparer, valider et programmer", module: "digital" }] },
    { key: "cms", label: "CMS rédactionnel", items: [{ href: "/cms", label: "Mes articles et contenus web", module: "cms" }] },
    { key: "archives", label: "Médiathèque digitale", items: [{ href: "/archives", label: "Archives et droits", module: "archives" }] },
  ];
  if (appRole !== "admin" && roles.length === 1 && roles[0] === "chef_edition") {
    const chefSections: NavigationSection[] = [
      { key: "overview", label: "Tableau de bord", items: [{ href: "/dashboard", label: "Centre de préparation antenne" }] },
      { key: "editions", label: "Mes éditions", items: [{ href: "/production/conducteurs", label: "Éditions et conducteurs", module: "writing" }] },
      { key: "production", label: "Sujets et reportages", items: [{ href: "/production/edition", label: "Production et ordre des séquences", module: "timeline" }] },
      { key: "scripts", label: "Scripts et lancements", items: [{ href: "/production/presentateur", label: "Préparation présentateur", module: "presenter" }] },
      { key: "coordination", label: "Équipes et invités", items: [
        { href: "/equipes", label: "Équipes", team: true },
        { href: "/production/invites", label: "Invités et intervenants", module: "guests" },
      ] },
      { key: "rapports", label: "Rapports d’édition", items: [{ href: "/rapports", label: "Bilans et rapports", module: "reports" }] },
    ];
    return chefSections.map((section) => ({ ...section, items: section.items.filter((item) =>
      item.adminOnly ? false : item.module ? canAccessProductionModule(appRole, roles, item.module) :
        item.station ? canAccessGuestStation(appRole, roles, item.station) : item.team ? ["rh", "pointeur"].includes(appRole) || roles.length > 0 : true,
    ) })).filter((section) => section.items.length > 0);
  }
  if (appRole !== "admin" && roles.length === 1 && ["journaliste", "correspondant"].includes(roles[0])) {
    const journalistSections: NavigationSection[] = [
      { key: "overview", label: "Mon espace", items: [{ href: "/dashboard", label: "Mes activités" }] },
      { key: "editorial", label: "Rédaction", items: [
        { href: "/redaction/suivi", label: "Proposer et suivre mes sujets", module: "newsroom" },
        { href: "/veille", label: "Veille éditoriale", module: "editorial" },
        { href: "/redaction?tab=missions", label: "Mes missions", module: "tasks" },
      ] },
      { key: "production", label: "Mes productions", items: [
        { href: "/production/edition", label: "Sujets de production", module: "timeline" },
        { href: "/cms", label: "Mes contenus web", module: "cms" },
        { href: "/archives", label: "Archives autorisées", module: "archives" },
      ] },
    ];
    return journalistSections.map((section) => ({ ...section, items: section.items.filter((item) =>
      item.adminOnly ? false : item.module ? canAccessProductionModule(appRole, roles, item.module) : true,
    ) })).filter((section) => section.items.length > 0);
  }
  if (appRole !== "admin" && roles.length === 1 && roles[0] === "presentateur") {
    const presenterSections: NavigationSection[] = [
      { key: "overview", label: "Mon espace", items: [{ href: "/dashboard", label: "Mes émissions" }] },
      { key: "antenne", label: "Présentation & antenne", items: [
        { href: "/production/presentateur", label: "Mes conducteurs et scripts", module: "presenter" },
        { href: "/production/antenne", label: "Mode antenne", module: "presenter" },
      ] },
      { key: "redaction", label: "Documentation éditoriale", items: [
        { href: "/redaction/suivi", label: "Sujets et informations", module: "newsroom" },
      ] },
    ];
    return presenterSections.map((section) => ({ ...section, items: section.items.filter((item) =>
      item.adminOnly ? false : item.module ? canAccessProductionModule(appRole, roles, item.module) : true,
    ) })).filter((section) => section.items.length > 0);
  }
  const sections: NavigationSection[] = [
    { key: "overview", label: "Vue générale", items: [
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
      { href: "/production/edition", label: "Pipeline des sujets", module: "timeline" },
    ] },
    { key: "antenne", label: "Antenne", items: [
      { href: "/production/conducteurs", label: "Émissions et conducteurs", module: "writing" },
      { href: "/production/presentateur", label: "Présentation et chronométrage", module: "presenter" },
      { href: "/production/invites", label: "Invités et intervenants", module: "guests" },
      ...(["accueil", "maquillage", "plateau"] as const).map((station) => ({ href: `/production/scanner/${station}`, label: `Scanner · ${station}`, station })),
    ] },
    { key: "digital", label: "Digital", items: [
      { href: "/cms", label: "CMS éditorial", module: "cms" },
      { href: "/numerique", label: "Publications et calendrier", module: "digital" },
    ] },
    { key: "mediatheque", label: "Médiathèque", items: [{ href: "/archives", label: "Archives et droits", module: "archives" }] },
    { key: "collaborateurs", label: "Collaborateurs", items: [
      { href: "/admin", label: "Utilisateurs et accès", adminOnly: true },
      { href: "/equipes", label: "Équipes", team: true },
      { href: "/pointage", label: "Présences et disponibilités", team: true },
      { href: "/administration/permissions", label: "Fonctions et permissions", adminOnly: true },
      ...ROLES.filter((role) => roles.includes(role.key)).map((role) => ({ href: `/roles/${role.key}`, label: `Espace ${role.label}` })),
    ] },
    { key: "rapports", label: "Rapports", items: [{ href: "/rapports", label: "Activité et performance", module: "reports" }] },
    { key: "systeme", label: "Administration système", items: [
      { href: "/administration/systeme", label: "Configuration et services", adminOnly: true },
      { href: "/administration/recherche", label: "Recherche globale", adminOnly: true },
    ] },
  ];
  return sections.map((section) => ({ ...section, items: section.items.filter((item) =>
    item.adminOnly ? appRole === "admin" : item.module ? canAccessProductionModule(appRole, roles, item.module) :
      item.station ? canAccessGuestStation(appRole, roles, item.station) : item.team ? ["admin", "rh", "pointeur"].includes(appRole) || roles.length > 0 : true,
  ) })).filter((section) => section.items.length > 0);
}

export function isNavigationItemActive(href: string, pathname: string, tab: string | null): boolean {
  const [path, query] = href.split("?");
  if (path !== pathname) return false;
  if (path === "/redaction") return (new URLSearchParams(query).get("tab") ?? "conferences") === (tab ?? "conferences");
  return new URLSearchParams(query).get("filter") === tab;
}
