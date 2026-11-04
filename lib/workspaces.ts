import type { RoleKey } from "@/lib/types";

export type WorkspaceType = {
  value: string;
  label: string;
};

export type WorkspaceField = {
  key: string;
  label: string;
  placeholder: string;
};

export type WorkspaceConfig = {
  title: string;
  description: string;
  collectionLabel: string;
  types: WorkspaceType[];
  fields: WorkspaceField[];
};

export type WorkspaceItem = {
  id: string;
  role_key: RoleKey;
  type: string;
  title: string;
  description: string;
  status: WorkflowStatus;
  due_at: string | null;
  details: Record<string, string>;
  assigned_to: string | null;
  assignee_name: string | null;
  created_at: string;
  updated_at: string;
};

export type WorkspaceAssignee = {
  id: string;
  nom: string;
};

export const WORKSPACES: Record<RoleKey, WorkspaceConfig> = {
  directeur_information: {
    title: "Pilotage éditorial",
    description:
      "Arbitrez les sujets, validez les angles et suivez la préparation des éditions.",
    collectionLabel: "Sujets et arbitrages",
    types: [
      { value: "sujet", label: "Sujet à traiter" },
      { value: "arbitrage", label: "Arbitrage éditorial" },
      { value: "edition", label: "Préparation d’édition" },
    ],
    fields: [
      { key: "edition", label: "Édition concernée", placeholder: "JT de 19 h 30" },
      { key: "source", label: "Source ou référence", placeholder: "Référence utile à l’arbitrage" },
    ],
  },
  redacteur_en_chef: {
    title: "Production de la rédaction",
    description:
      "Répartissez les sujets, suivez les papiers et préparez le bouclage des journaux.",
    collectionLabel: "Sujets et affectations",
    types: [
      { value: "reportage", label: "Reportage" },
      { value: "article", label: "Papier / article" },
      { value: "validation", label: "Validation éditoriale" },
    ],
    fields: [
      { key: "journaliste", label: "Journaliste affecté", placeholder: "Nom du journaliste" },
      { key: "edition", label: "Édition", placeholder: "JT de 19 h 30" },
    ],
  },
  journaliste: {
    title: "Espace journaliste",
    description:
      "Suivez vos sujets, préparez vos séquences et partagez vos éléments avec la rédaction.",
    collectionLabel: "Mes sujets",
    types: [
      { value: "reportage", label: "Reportage" },
      { value: "interview", label: "Interview" },
      { value: "duplex", label: "Duplex" },
      { value: "chronique", label: "Chronique" },
      { value: "lancement", label: "Lancement" },
      { value: "plateau", label: "Plateau" },
    ],
    fields: [
      { key: "edition", label: "Édition", placeholder: "JT de 19 h 30" },
      { key: "source", label: "Source / contact", placeholder: "Référence de travail" },
    ],
  },
  community_manager: {
    title: "Réseaux et publications",
    description:
      "Planifiez les publications, organisez les campagnes et traitez la modération.",
    collectionLabel: "Publications et modération",
    types: [
      { value: "publication", label: "Publication" },
      { value: "moderation", label: "Modération" },
      { value: "campagne", label: "Campagne sociale" },
    ],
    fields: [
      { key: "canal", label: "Canal", placeholder: "Facebook, YouTube, Instagram…" },
      { key: "lien", label: "Lien du contenu", placeholder: "URL du contenu ou du média" },
    ],
  },
  presentateur: {
    title: "Préparation de l’antenne",
    description:
      "Préparez les conducteurs, les interviews et les répétitions avant le direct.",
    collectionLabel: "Conducteurs et préparation antenne",
    types: [
      { value: "conducteur", label: "Conducteur" },
      { value: "interview", label: "Interview" },
      { value: "repetition", label: "Répétition" },
    ],
    fields: [
      { key: "invite", label: "Invité", placeholder: "Nom de l’invité" },
      { key: "plateau", label: "Plateau", placeholder: "Studio ou émission" },
    ],
  },
  maquilleuse: {
    title: "Planning des loges",
    description:
      "Organisez les passages maquillage et préparez les loges des intervenants.",
    collectionLabel: "Passages et préparation des loges",
    types: [
      { value: "passage", label: "Passage maquillage" },
      { value: "loge", label: "Préparation de loge" },
      { value: "reassort", label: "Réassort matériel" },
    ],
    fields: [
      { key: "intervenant", label: "Intervenant", placeholder: "Présentateur ou invité" },
      { key: "loge", label: "Loge / plateau", placeholder: "Loge ou studio concerné" },
    ],
  },
  regie_son_image: {
    title: "Contrôle de la régie",
    description:
      "Suivez les vérifications son et image, la préparation des plateaux et les incidents.",
    collectionLabel: "Contrôles et incidents techniques",
    types: [
      { value: "controle", label: "Contrôle technique" },
      { value: "incident", label: "Incident régie" },
      { value: "plateau", label: "Préparation plateau" },
    ],
    fields: [
      { key: "equipement", label: "Équipement / source", placeholder: "Caméra, micro, source SDI…" },
      { key: "studio", label: "Studio", placeholder: "Studio A" },
    ],
  },
  secretariat: {
    title: "Coordination administrative",
    description:
      "Gérez les rendez-vous, le courrier entrant et les réservations de salles.",
    collectionLabel: "Agenda et suivi administratif",
    types: [
      { value: "rendez_vous", label: "Rendez-vous" },
      { value: "courrier", label: "Courrier" },
      { value: "reservation", label: "Réservation de salle" },
    ],
    fields: [
      { key: "contact", label: "Contact", placeholder: "Nom du contact ou destinataire" },
      { key: "lieu", label: "Lieu / salle", placeholder: "Salle ou lieu concerné" },
    ],
  },
  juriste: {
    title: "Suivi juridique",
    description:
      "Suivez les contrats, les droits d’image et les dossiers juridiques en cours.",
    collectionLabel: "Contrats et dossiers juridiques",
    types: [
      { value: "contrat", label: "Contrat" },
      { value: "droit_image", label: "Droit à l’image" },
      { value: "dossier", label: "Dossier juridique" },
    ],
    fields: [
      { key: "reference", label: "Référence du dossier", placeholder: "Référence interne" },
      { key: "partie", label: "Partie concernée", placeholder: "Intervenant ou organisation" },
    ],
  },
  pole_innovation_tech: {
    title: "Opérations innovation et tech",
    description:
      "Coordonnez les incidents, les projets et les déploiements techniques.",
    collectionLabel: "Incidents et projets techniques",
    types: [
      { value: "incident", label: "Incident" },
      { value: "projet", label: "Projet" },
      { value: "deploiement", label: "Déploiement" },
    ],
    fields: [
      { key: "systeme", label: "Système concerné", placeholder: "Encodeur, signal, TV+ OS…" },
      { key: "priorite", label: "Priorité", placeholder: "Basse, normale, urgente…" },
    ],
  },
};

export const WORKFLOW_STATUSES = [
  { value: "a_faire", label: "À faire" },
  { value: "en_cours", label: "En cours" },
  { value: "bloque", label: "Bloqué" },
  { value: "termine", label: "Terminé" },
] as const;

export type WorkflowStatus = (typeof WORKFLOW_STATUSES)[number]["value"];

export function isWorkflowStatus(value: unknown): value is WorkflowStatus {
  return (
    typeof value === "string" &&
    WORKFLOW_STATUSES.some((status) => status.value === value)
  );
}
