export const ROLE_KEYS = [
  "directeur_information",
  "president_directeur_general",
  "redacteur_en_chef",
  "chef_edition",
  "journaliste",
  "correspondant",
  "monteur",
  "realisateur",
  "community_manager",
  "presentateur",
  "maquilleuse",
  "regie_son_image",
  "secretariat",
  "juriste",
  "documentaliste",
  "pole_innovation_tech",
  "responsable_production",
  "chef_service_web",
  "redacteur_web",
  "responsable_rh",
] as const;

export type RoleKey = (typeof ROLE_KEYS)[number];

export function isRoleKey(value: unknown): value is RoleKey {
  return typeof value === "string" && ROLE_KEYS.some((role) => role === value);
}

export type RoleAssignments = RoleKey | readonly RoleKey[] | null;

export function normalizeRoleMetiers(value: unknown, primary?: unknown): RoleKey[] {
  const roles = Array.isArray(value) ? value.filter(isRoleKey) : [];
  return Array.from(new Set(isRoleKey(primary)?[primary,...roles]:roles));
}

export function hasBusinessRole(assignments: RoleAssignments, role: RoleKey): boolean {
  if (!assignments) return false;
  return Array.isArray(assignments) ? assignments.includes(role) : assignments === role;
}

export type Statut = "actif" | "conge" | "inactif";

export const APP_ROLES = ["admin", "rh", "pointeur", "en_attente"] as const;

export type AppRole = (typeof APP_ROLES)[number];

export function isAppRole(value: unknown): value is AppRole {
  return typeof value === "string" && APP_ROLES.some((role) => role === value);
}

export type Member = {
  id: string;
  matricule?: string;
  fonctionsMetier?: RoleKey[];
  nom: string;
  email: string;
  telephone: string;
  role: RoleKey;
  statut: Statut;
};

export type Pointage = {
  arrivee?: string;
  depart?: string;
};
