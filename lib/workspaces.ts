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
  responsable_production: {
    title:"Planification et livraisons",description:"Organiser les tournages, les équipes et les moyens techniques.",collectionLabel:"Interventions et productions",
    types:[{value:"tournage",label:"Tournage"},{value:"planning",label:"Affectation technique"},{value:"livraison",label:"Livraison attendue"},{value:"incident",label:"Incident / besoin matériel"}],
    fields:[{key:"edition",label:"Émission / production",placeholder:"Mid’Info"},{key:"studio",label:"Studio / lieu",placeholder:"Plateau ou terrain"},{key:"equipe",label:"Équipe",placeholder:"Équipe technique"},{key:"materiel",label:"Moyens nécessaires",placeholder:"Caméra, régie, éclairage"}]
  },
  chef_service_web: {
    title:"Pilotage Web",description:"Coordonner et vérifier le travail de l'équipe digitale.",collectionLabel:"Commandes et contrôles du service Web",
    types:[{value:"commande",label:"Commande éditoriale"},{value:"diffusion",label:"Contrôle de diffusion"},{value:"incident",label:"Difficulté signalée"},{value:"bilan",label:"Suivi de bilan"}],
    fields:[{key:"canal",label:"Canal",placeholder:"Site, Facebook, WhatsApp…"},{key:"support",label:"Support attendu",placeholder:"Article, replay, pastille…"},{key:"lien",label:"Lien / preuve",placeholder:"https://…"},{key:"observation",label:"Observation",placeholder:"Motif de blocage ou consigne"}]
  },
  redacteur_web: {
    title:"Production des articles",description:"Traiter les commandes et suivre les corrections avant validation.",collectionLabel:"Commandes éditoriales Web",
    types:[{value:"article",label:"Article"},{value:"correction",label:"Correction"},{value:"verification",label:"Vérification des sources"},{value:"seo",label:"Préparation SEO"}],
    fields:[{key:"angle",label:"Angle",placeholder:"Angle éditorial"},{key:"source",label:"Sources et références",placeholder:"Sources confirmées"},{key:"lien",label:"Lien vers le contenu",placeholder:"https://…"},{key:"note",label:"Consigne / correction",placeholder:"Éléments à compléter"}]
  },
  responsable_rh: {
    title:"Gestion RH",description:"Suivre les demandes et échéances du personnel.",collectionLabel:"Dossiers et demandes RH",
    types:[{value:"conge",label:"Demande de congé"},{value:"absence",label:"Justification d’absence"},{value:"dossier",label:"Dossier collaborateur"},{value:"rapport",label:"Rapport RH"},{value:"planning",label:"Planning du personnel"}],
    fields:[{key:"reference",label:"Référence du dossier",placeholder:"Matricule / référence"},{key:"periode",label:"Période",placeholder:"Dates concernées"},{key:"decision",label:"Décision administrative",placeholder:"À traiter / accord / refus"}]
  },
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
  president_directeur_general: {
    title: "Pilotage de direction",
    description: "Consultez les indicateurs, les décisions de direction et les risques majeurs du groupe.",
    collectionLabel: "Priorités de direction",
    types: [
      { value: "priorite", label: "Priorité stratégique" },
      { value: "decision", label: "Décision de direction" },
      { value: "risque", label: "Risque à suivre" },
    ],
    fields: [
      { key: "responsable", label: "Responsable", placeholder: "Nom du responsable" },
      { key: "perimetre", label: "Périmètre", placeholder: "Groupe, antenne ou projet" },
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
  chef_edition: {
    title: "Pilotage de tranche",
    description: "Préparez l’ordre du jour, les affectations et les passages de relais éditoriaux.",
    collectionLabel: "Ordre du jour et relais",
    types: [
      { value: "conference", label: "Conférence de tranche" },
      { value: "relais", label: "Passage de relais" },
      { value: "sujet", label: "Sujet à suivre" },
    ],
    fields: [
      { key: "tranche", label: "Tranche", placeholder: "Matin, midi, soir…" },
      { key: "edition", label: "Édition", placeholder: "Nom de l’édition" },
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
  correspondant: {
    title: "Espace correspondant",
    description: "Consultez les missions terrain et transmettez les éléments à la rédaction.",
    collectionLabel: "Missions terrain",
    types: [
      { value: "information", label: "Information terrain" },
      { value: "couverture", label: "Couverture" },
      { value: "transmission", label: "Transmission média" },
    ],
    fields: [
      { key: "pays", label: "Pays / zone", placeholder: "Pays ou région" },
      { key: "contact", label: "Source / contact", placeholder: "Référence de terrain" },
    ],
  },
  monteur:{title:"Montage",description:"Montage, corrections et livraison des sujets",collectionLabel:"File de montage",types:[{value:"montage",label:"Montage"},{value:"correction",label:"Correction"},{value:"export",label:"Export / livraison"}],fields:[{key:"brief",label:"Brief / lien des rushes",placeholder:"Référence des médias"},{key:"format",label:"Format",placeholder:"16:9, 9:16…"},{key:"duree",label:"Durée demandée",placeholder:"15 minutes"},{key:"livraison",label:"Lien du fichier livré",placeholder:"https://…"}]},
  realisateur: {
    title: "Espace réalisation",
    description: "Suivez les éléments techniques et les séquences nécessaires à la conduite du direct.",
    collectionLabel: "Préparation du plateau",
    types: [
      { value: "sequence", label: "Séquence" },
      { value: "media", label: "Média à vérifier" },
      { value: "incident", label: "Incident technique" },
    ],
    fields: [
      { key: "source", label: "Source technique", placeholder: "Caméra, vidéo, duplex…" },
      { key: "cue", label: "Cue / consigne", placeholder: "Consigne de réalisation" },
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
      { key: "heure", label: "Heure à Libreville", placeholder: "HH:MM" },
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
  documentaliste: {
    title: "Documentation et archives",
    description: "Indexez les contenus, vérifiez les droits et retrouvez les ressources documentaires.",
    collectionLabel: "Indexation documentaire",
    types: [
      { value: "indexation", label: "Indexation" },
      { value: "droits", label: "Vérification des droits" },
      { value: "recherche", label: "Recherche d’archive" },
    ],
    fields: [
      { key: "format", label: "Format", placeholder: "Vidéo, audio, article…" },
      { key: "droits", label: "Droits", placeholder: "Droits d’utilisation" },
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
      { key: "systeme", label: "Système concerné", placeholder: "Encodeur, signal, TV+A OS…" },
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

