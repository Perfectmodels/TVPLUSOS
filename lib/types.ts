export const ROLE_KEYS = [
  "directeur_information",
  "redacteur_en_chef",
  "journaliste",
  "community_manager",
  "presentateur",
  "maquilleuse",
  "regie_son_image",
  "secretariat",
  "juriste",
  "pole_innovation_tech",
] as const;

export type RoleKey = (typeof ROLE_KEYS)[number];

export function isRoleKey(value: unknown): value is RoleKey {
  return typeof value === "string" && ROLE_KEYS.some((role) => role === value);
}

export type Statut = "actif" | "conge" | "inactif";

export const APP_ROLES = ["admin", "rh", "pointeur", "en_attente"] as const;

export type AppRole = (typeof APP_ROLES)[number];

export function isAppRole(value: unknown): value is AppRole {
  return typeof value === "string" && APP_ROLES.some((role) => role === value);
}

export type Member = {
  id: string;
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
