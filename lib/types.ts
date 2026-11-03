export type RoleKey =
  | "directeur_information"
  | "redacteur_en_chef"
  | "community_manager"
  | "presentateur"
  | "maquilleuse"
  | "regie_son_image"
  | "secretariat"
  | "juriste"
  | "pole_innovation_tech";

export type Statut = "actif" | "conge" | "inactif";

export type AppRole = "admin" | "rh" | "pointeur" | "en_attente";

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
