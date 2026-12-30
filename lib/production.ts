import { hasBusinessRole, ROLE_KEYS, type AppRole, type RoleAssignments, type RoleKey } from "@/lib/types";

export const PRODUCTION_MODULES = [
  "newsroom",
  "overview",
  "editorial",
  "digital",
  "archives",
  "cms",
  "reports",
  "tasks",
  "writing",
  "timeline",
  "presenter",
  "guests",
] as const;

export type ProductionModule = (typeof PRODUCTION_MODULES)[number];
export function isProductionModule(v:unknown):v is ProductionModule{return typeof v==="string"&&PRODUCTION_MODULES.some(m=>m===v)}
export function normalizeDeniedModules(v:unknown):ProductionModule[]{return Array.isArray(v)?[...new Set(v.filter(isProductionModule))]:[];}
export type GuestStation = "accueil" | "maquillage" | "plateau";

const MODULE_ROLES: Record<ProductionModule, readonly RoleKey[]> = {
  newsroom: ["chef_service_web", "redacteur_web", "directeur_information", "redacteur_en_chef", "chef_edition", "journaliste", "correspondant", "presentateur", "community_manager"],
  overview: ["responsable_production", "directeur_information", "president_directeur_general", "redacteur_en_chef", "chef_edition"],
  editorial: ["chef_service_web", "redacteur_web", "directeur_information", "redacteur_en_chef", "chef_edition", "journaliste", "correspondant", "community_manager"],
  digital: ["chef_service_web", "redacteur_web", "directeur_information", "redacteur_en_chef", "chef_edition", "journaliste", "community_manager"],
  archives: ["chef_service_web", "redacteur_web", "directeur_information", "redacteur_en_chef", "journaliste", "community_manager", "documentaliste"],
  cms: ["chef_service_web", "redacteur_web", "directeur_information", "redacteur_en_chef", "chef_edition", "journaliste", "correspondant"],
  reports: ["responsable_production", "directeur_information", "president_directeur_general", "redacteur_en_chef", "chef_edition"],
  tasks: ROLE_KEYS,
  writing: ["directeur_information", "redacteur_en_chef", "chef_edition"],
  timeline: ["responsable_production", "directeur_information", "redacteur_en_chef", "chef_edition", "journaliste", "correspondant", "realisateur"],
  presenter: ["directeur_information", "redacteur_en_chef", "chef_edition", "presentateur", "realisateur"],
  guests: ["responsable_production",
    "directeur_information",
    "redacteur_en_chef",
    "chef_edition",
    "maquilleuse",
    "presentateur",
    "regie_son_image",
  ],
};

const STATION_ROLES: Record<GuestStation, readonly RoleKey[]> = {
  accueil: ["maquilleuse"],
  maquillage: ["maquilleuse"],
  plateau: ["regie_son_image", "maquilleuse"],
};

export function canAccessProductionModule(
  appRole: AppRole | null,
  roleMetier: RoleAssignments,
  module: ProductionModule,
  denied:readonly ProductionModule[]=[],
) {
  if (!appRole || appRole === "en_attente") return false;
  return appRole === "admin" || !denied.includes(module)&&MODULE_ROLES[module].some((role) => hasBusinessRole(roleMetier, role));
}

export function canAccessGuestStation(
  appRole: AppRole | null,
  roleMetier: RoleAssignments,
  station: GuestStation,
  denied:readonly ProductionModule[]=[],
) {
  if (!appRole || appRole === "en_attente") return false;
  return appRole === "admin" || !denied.includes("guests")&&STATION_ROLES[station].some((role) => hasBusinessRole(roleMetier, role));
}

export function canManageGuests(appRole: AppRole | null, roleMetier: RoleAssignments) {
  return (
    appRole === "admin" ||
    hasBusinessRole(roleMetier, "directeur_information") ||
    hasBusinessRole(roleMetier, "redacteur_en_chef") ||
    hasBusinessRole(roleMetier, "chef_edition")
  );
}

export function canAdvanceGuest(appRole:AppRole|null,roleMetier:RoleAssignments,action:string){
 if(action==="ready")return appRole==="admin"||hasBusinessRole(roleMetier,"maquilleuse");
 if(action==="finish")return appRole==="admin"||hasBusinessRole(roleMetier,"maquilleuse")||hasBusinessRole(roleMetier,"regie_son_image");
 return canManageGuests(appRole,roleMetier);
}
export function canControlLive(appRole: AppRole | null, roleMetier: RoleAssignments) {
  return appRole === "admin" ||
    hasBusinessRole(roleMetier, "directeur_information") ||
    hasBusinessRole(roleMetier, "redacteur_en_chef") ||
    hasBusinessRole(roleMetier, "chef_edition") ||
    hasBusinessRole(roleMetier, "realisateur");
}

export const SUBJECT_TYPES = [
  { value: "reportage", label: "Reportage" },
  { value: "interview", label: "Interview" },
  { value: "duplex", label: "Duplex" },
  { value: "chronique", label: "Chronique" },
  { value: "lancement", label: "Lancement" },
  { value: "plateau", label: "Plateau" },
] as const;

export const SUBJECT_WORKFLOW = [
  { value: "a_ecrire", label: "À écrire" },
  { value: "en_redaction", label: "Rédaction" },
  { value: "terrain", label: "Terrain" },
  { value: "montage", label: "Montage" },
  { value: "validation", label: "Validation" },
  { value: "livre", label: "Livré" },
  { value: "diffuse", label: "Diffusé" },
] as const;

export type SubjectType = (typeof SUBJECT_TYPES)[number]["value"];
export type SubjectWorkflow = (typeof SUBJECT_WORKFLOW)[number]["value"];

export function isSubjectType(value: unknown): value is SubjectType {
  return typeof value === "string" && SUBJECT_TYPES.some((item) => item.value === value);
}

export function isSubjectWorkflow(value: unknown): value is SubjectWorkflow {
  return typeof value === "string" && SUBJECT_WORKFLOW.some((item) => item.value === value);
}

export const GUEST_STAGES = [
  { value: "invite_sent", label: "Invitation enregistrée" },
  { value: "confirmed", label: "Confirmé" },
  { value: "qr_issued", label: "QR généré" },
  { value: "en_route", label: "En chemin" },
  { value: "arrived", label: "Accueil" },
  { value: "makeup_1", label: "Maquillage 1/2" },
  { value: "makeup_2", label: "Maquillage 2/2" },
  { value: "ready", label: "Prêt plateau" },
  { value: "on_stage", label: "Sur plateau" },
  { value: "finished", label: "Terminé" },
] as const;

export type GuestStage = (typeof GUEST_STAGES)[number]["value"];

export function isGuestStation(value: unknown): value is GuestStation {
  return value === "accueil" || value === "maquillage" || value === "plateau";
}

export function isGuestStage(value: unknown): value is GuestStage {
  return typeof value === "string" && GUEST_STAGES.some((stage) => stage.value === value);
}

