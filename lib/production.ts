import type { AppRole, RoleKey } from "@/lib/types";

export const PRODUCTION_MODULES = [
  "overview",
  "writing",
  "timeline",
  "presenter",
  "guests",
] as const;

export type ProductionModule = (typeof PRODUCTION_MODULES)[number];
export type GuestStation = "accueil" | "maquillage" | "plateau";

const MODULE_ROLES: Record<ProductionModule, readonly RoleKey[]> = {
  overview: ["directeur_information", "redacteur_en_chef"],
  writing: ["directeur_information", "redacteur_en_chef"],
  timeline: ["directeur_information", "redacteur_en_chef", "journaliste"],
  presenter: ["redacteur_en_chef", "presentateur"],
  guests: [
    "directeur_information",
    "redacteur_en_chef",
    "secretariat",
    "maquilleuse",
    "presentateur",
    "regie_son_image",
  ],
};

const STATION_ROLES: Record<GuestStation, readonly RoleKey[]> = {
  accueil: ["secretariat"],
  maquillage: ["maquilleuse"],
  plateau: ["regie_son_image", "presentateur"],
};

export function canAccessProductionModule(
  appRole: AppRole | null,
  roleMetier: RoleKey | null,
  module: ProductionModule,
) {
  return appRole === "admin" || (!!roleMetier && MODULE_ROLES[module].includes(roleMetier));
}

export function canAccessGuestStation(
  appRole: AppRole | null,
  roleMetier: RoleKey | null,
  station: GuestStation,
) {
  return appRole === "admin" || (!!roleMetier && STATION_ROLES[station].includes(roleMetier));
}

export function canManageGuests(appRole: AppRole | null, roleMetier: RoleKey | null) {
  return (
    appRole === "admin" ||
    roleMetier === "directeur_information" ||
    roleMetier === "redacteur_en_chef" ||
    roleMetier === "secretariat"
  );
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
  { value: "invite_sent", label: "Invitation envoyée" },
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
