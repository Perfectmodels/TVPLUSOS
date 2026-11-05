export const CONFERENCE_TYPES = [
  { value: "generale", label: "Conférence générale" },
  { value: "tranche", label: "Conférence de tranche" },
  { value: "emission", label: "Conférence d’émission" },
  { value: "numerique", label: "Conférence numérique" },
  { value: "speciale", label: "Conférence spéciale" },
  { value: "crise", label: "Conférence de crise" },
  { value: "bilan", label: "Conférence de bilan" },
] as const;

export const CONFERENCE_STATUSES = [
  { value: "planifiee", label: "Planifiée" },
  { value: "ouverte", label: "Ouverte" },
  { value: "en_cours", label: "En cours" },
  { value: "cloturee", label: "Clôturée" },
  { value: "annulee", label: "Annulée" },
  { value: "archivee", label: "Archivée" },
] as const;

export const DECISION_TYPES = [
  { value: "traiter", label: "Traiter le sujet" },
  { value: "ne_pas_traiter", label: "Ne pas traiter" },
  { value: "poursuivre_verification", label: "Poursuivre la vérification" },
  { value: "envoyer_equipe", label: "Envoyer une équipe" },
  { value: "preparer_duplex", label: "Préparer un duplex" },
  { value: "inviter_intervenant", label: "Inviter un intervenant" },
  { value: "modifier_angle", label: "Modifier l’angle" },
  { value: "reporter", label: "Reporter" },
  { value: "annuler", label: "Annuler le traitement" },
  { value: "diffuser_urgence", label: "Diffuser en urgence" },
] as const;

export const DECISION_STATUSES = [
  { value: "a_executer", label: "À exécuter" },
  { value: "en_cours", label: "En cours" },
  { value: "executee", label: "Exécutée" },
  { value: "annulee", label: "Annulée" },
] as const;

export const MISSION_STATUSES = [
  { value: "a_affecter", label: "À affecter" },
  { value: "affectee", label: "Affectée" },
  { value: "acceptee", label: "Acceptée" },
  { value: "refusee", label: "Refusée" },
  { value: "en_cours", label: "En cours" },
  { value: "bloquee", label: "Bloquée" },
  { value: "en_retard", label: "En retard" },
  { value: "livree", label: "Livrée" },
  { value: "a_corriger", label: "À corriger" },
  { value: "validee", label: "Validée" },
  { value: "annulee", label: "Annulée" },
  { value: "cloturee", label: "Clôturée" },
] as const;

export const MISSION_PRIORITIES = [
  { value: "faible", label: "Faible" },
  { value: "normale", label: "Normale" },
  { value: "importante", label: "Importante" },
  { value: "urgente", label: "Urgente" },
] as const;

export const TASK_STATUSES = [
  { value: "a_faire", label: "À faire" },
  { value: "en_cours", label: "En cours" },
  { value: "bloquee", label: "Bloquée" },
  { value: "terminee", label: "Terminée" },
] as const;

export const isEnumValue = <T extends readonly { value: string }[]>(values: T, value: unknown): value is T[number]["value"] =>
  typeof value === "string" && values.some((item) => item.value === value);
