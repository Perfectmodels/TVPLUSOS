import { hasBusinessRole, type AppRole, type RoleAssignments } from "@/lib/types";

export const SOURCE_TYPES = [
  { value: "personne", label: "Personne" },
  { value: "institution", label: "Institution" },
  { value: "agence", label: "Agence de presse" },
  { value: "media", label: "Média" },
  { value: "site", label: "Site Internet" },
  { value: "reseau_social", label: "Réseau social" },
  { value: "document", label: "Document" },
  { value: "communique", label: "Communiqué" },
  { value: "correspondant", label: "Correspondant" },
  { value: "temoin", label: "Témoin" },
  { value: "confidentielle", label: "Source confidentielle" },
  { value: "technique", label: "Flux technique" },
] as const;

export const SOURCE_RELIABILITY = [
  { value: "inconnue", label: "Inconnue" },
  { value: "faible", label: "Faible" },
  { value: "moyenne", label: "Moyenne" },
  { value: "bonne", label: "Bonne" },
  { value: "elevee", label: "Élevée" },
  { value: "officielle", label: "Officielle" },
] as const;

export const WATCH_STATUSES = [
  { value: "nouveau", label: "Nouveau" },
  { value: "a_examiner", label: "À examiner" },
  { value: "en_verification", label: "En vérification" },
  { value: "retenu", label: "Retenu" },
  { value: "rejete", label: "Rejeté" },
  { value: "fusionne", label: "Fusionné" },
  { value: "transforme", label: "Transformé en événement" },
  { value: "archive", label: "Archivé" },
] as const;

export const WATCH_URGENCIES = [
  { value: "faible", label: "Faible" },
  { value: "normale", label: "Normale" },
  { value: "importante", label: "Importante" },
  { value: "urgente", label: "Urgente" },
] as const;

export const VERIFICATION_OUTCOMES = [
  { value: "partielle", label: "Partiellement vérifiée" },
  { value: "confirmee", label: "Confirmée" },
  { value: "contradictoire", label: "Contradictoire" },
  { value: "fausse", label: "Fausse" },
  { value: "non_verifiable", label: "Non vérifiable" },
] as const;

export const EVENT_STATUSES = [
  { value: "brouillon", label: "Brouillon" },
  { value: "a_valider", label: "À valider" },
  { value: "valide", label: "Validé" },
  { value: "actif", label: "Actif" },
  { value: "en_suivi", label: "En suivi" },
  { value: "suspendu", label: "Suspendu" },
  { value: "cloture", label: "Clôturé" },
  { value: "archive", label: "Archivé" },
] as const;

export type SourceType = (typeof SOURCE_TYPES)[number]["value"];
export type SourceReliability = (typeof SOURCE_RELIABILITY)[number]["value"];
export type WatchStatus = (typeof WATCH_STATUSES)[number]["value"];
export type WatchUrgency = (typeof WATCH_URGENCIES)[number]["value"];
export type VerificationOutcome = (typeof VERIFICATION_OUTCOMES)[number]["value"];
export type EditorialEventStatus = (typeof EVENT_STATUSES)[number]["value"];

export function isOneOf<const T extends readonly { value: string }[]>(
  values: T,
  value: unknown,
): value is T[number]["value"] {
  return typeof value === "string" && values.some((item) => item.value === value);
}

export function canManageEditorial(role: AppRole | null, roleMetier: RoleAssignments) {
  return role === "admin" || hasBusinessRole(roleMetier, "directeur_information") ||
    hasBusinessRole(roleMetier, "redacteur_en_chef") || hasBusinessRole(roleMetier, "chef_edition");
}

export function canManageDigital(role:AppRole|null,jobs:RoleAssignments){return role!=="en_attente"&&(canManageEditorial(role,jobs)||hasBusinessRole(jobs,"chef_service_web"));}
export function canWriteWeb(role:AppRole|null,jobs:RoleAssignments){return role!=="en_attente"&&(canManageDigital(role,jobs)||hasBusinessRole(jobs,"redacteur_web"));}
export function canIndexArchives(role:AppRole|null,jobs:RoleAssignments){return role!=="en_attente"&&(canManageEditorial(role,jobs)||hasBusinessRole(jobs,"documentaliste"));}
