import type { RoleKey } from "./types";

export type RoleConfig = {
  key: RoleKey;
  label: string;
  description: string;
  missions: string[];
  indicateurs: { label: string; value: string }[];
  dashboard: {
    agendaTitle: string;
    focusTitle: string;
    agenda: {
      time: string;
      title: string;
      detail: string;
      state: "termine" | "en_cours" | "a_venir";
    }[];
    focus: { label: string; value: string; detail: string }[];
  };
};

export const ROLES: RoleConfig[] = [
  {
    key: "directeur_information",
    label: "Directeur de l'information",
    description:
      "Pilotage éditorial global du groupe : ligne éditoriale, arbitrage des sujets sensibles, validation des grilles info.",
    missions: [
      "Valider la ligne éditoriale de la semaine",
      "Arbitrer les sujets sensibles avant diffusion",
      "Présider la conférence de rédaction",
    ],
    indicateurs: [
      { label: "Sujets validés (jour)", value: "12" },
      { label: "En attente d'arbitrage", value: "4" },
    ],
    dashboard: {
      agendaTitle: "Pilotage éditorial",
      focusTitle: "Décisions à suivre",
      agenda: [
        { time: "08:30", title: "Conférence de rédaction", detail: "Prioriser les sujets et fixer les angles du jour.", state: "termine" },
        { time: "11:00", title: "Arbitrage des sujets sensibles", detail: "Relire les éléments et confirmer les validations nécessaires.", state: "en_cours" },
        { time: "16:00", title: "Validation de la grille info", detail: "Finaliser les sujets retenus pour les éditions du soir.", state: "a_venir" },
      ],
      focus: [
        { label: "En attente d'arbitrage", value: "4", detail: "À traiter avant le bouclage" },
        { label: "Prochaine édition", value: "19:30", detail: "Journal télévisé" },
      ],
    },
  },
  {
    key: "president_directeur_general",
    label: "Président-Directeur Général",
    description: "Supervision stratégique du groupe, consultation des indicateurs et décisions de direction.",
    missions: ["Consulter les rapports de direction", "Arbitrer les priorités stratégiques", "Suivre les risques majeurs"],
    indicateurs: [{ label: "Alertes critiques", value: "À suivre" }, { label: "Éditions du jour", value: "À jour" }],
    dashboard: {
      agendaTitle: "Agenda de direction",
      focusTitle: "Synthèse exécutive",
      agenda: [
        { time: "09:00", title: "Point de situation", detail: "Consulter les événements et sujets prioritaires de la journée.", state: "en_cours" },
        { time: "17:00", title: "Revue des éditions", detail: "Faire le point avec les responsables éditoriaux.", state: "a_venir" },
      ],
      focus: [
        { label: "Décisions en attente", value: "À suivre", detail: "Validation par les responsables autorisés" },
        { label: "Prochaine revue", value: "17:00", detail: "Point de direction" },
      ],
    },
  },
  {
    key: "redacteur_en_chef",
    label: "Rédacteurs en chef",
    description:
      "Répartition des sujets entre journalistes, validation des papiers et bouclage des journaux.",
    missions: [
      "Répartir les sujets de la conférence du matin",
      "Relire et valider les papiers du JT",
      "Boucler le conducteur de 19h30",
    ],
    indicateurs: [
      { label: "Sujets en production", value: "47" },
      { label: "Papiers à valider", value: "9" },
    ],
    dashboard: {
      agendaTitle: "Production des éditions",
      focusTitle: "Suivi de rédaction",
      agenda: [
        { time: "09:00", title: "Répartition des sujets", detail: "Assigner les angles et les journalistes après la conférence.", state: "termine" },
        { time: "14:00", title: "Relecture des papiers", detail: "Vérifier les informations, les titres et les éléments visuels.", state: "en_cours" },
        { time: "18:00", title: "Bouclage du conducteur", detail: "Ordonner les séquences et confirmer la durée du JT de 19h30.", state: "a_venir" },
      ],
      focus: [
        { label: "Papiers à valider", value: "9", detail: "À relire avant le bouclage" },
        { label: "Sujets en production", value: "47", detail: "Toutes éditions confondues" },
      ],
    },
  },
  {
    key: "chef_edition",
    label: "Chef d’édition",
    description: "Coordination d’une tranche, ordre du jour, conférences et passage de relais entre les équipes.",
    missions: ["Préparer la conférence de tranche", "Suivre les décisions et les échéances", "Organiser le passage de relais"],
    indicateurs: [{ label: "Sujets à l’ordre du jour", value: "À suivre" }, { label: "Décisions ouvertes", value: "À suivre" }],
    dashboard: {
      agendaTitle: "Conduite de la tranche",
      focusTitle: "Préparation de l’édition",
      agenda: [
        { time: "08:30", title: "Conférence de tranche", detail: "Examiner les événements, priorités et affectations.", state: "en_cours" },
        { time: "11:00", title: "Passage de relais", detail: "Transmettre les sujets actifs et les points non résolus.", state: "a_venir" },
      ],
      focus: [
        { label: "Sujets à arbitrer", value: "À suivre", detail: "Ordre du jour de la conférence" },
        { label: "Prochaine tranche", value: "11:00", detail: "Relais éditorial" },
      ],
    },
  },
  {
    key: "journaliste",
    label: "Journalistes (JRI)",
    description:
      "Préparation des reportages, interviews et séquences confiés par la rédaction.",
    missions: [
      "Préparer les sujets et vérifier les sources",
      "Renseigner l’avancement des séquences",
      "Transmettre les éléments au conducteur",
    ],
    indicateurs: [
      { label: "Sujets qui me sont confiés", value: "À jour" },
      { label: "Prochaine échéance", value: "À venir" },
    ],
    dashboard: {
      agendaTitle: "Mes sujets",
      focusTitle: "Préparation des séquences",
      agenda: [],
      focus: [],
    },
  },
  {
    key: "correspondant",
    label: "Correspondant",
    description: "Transmission mobile d’informations, sources et médias depuis le terrain.",
    missions: ["Transmettre des informations sourcées", "Partager les médias du terrain", "Signaler les difficultés de couverture"],
    indicateurs: [{ label: "Missions affectées", value: "À jour" }, { label: "Dernière transmission", value: "À suivre" }],
    dashboard: {
      agendaTitle: "Missions terrain",
      focusTitle: "Transmission éditoriale",
      agenda: [
        { time: "08:00", title: "Vérifier les consignes", detail: "Consulter les sujets, contacts et échéances affectés.", state: "en_cours" },
        { time: "12:00", title: "Envoyer le point terrain", detail: "Transmettre les faits, sources et éléments médias recueillis.", state: "a_venir" },
      ],
      focus: [
        { label: "Missions affectées", value: "À jour", detail: "Espace correspondant" },
        { label: "Connectivité", value: "Mobile", detail: "Prévoir les transmissions différées si nécessaire" },
      ],
    },
  },
 {key:"monteur",label:"Monteur",description:"Montage des reportages et livraison des sujets.",missions:["Monter les sujets","Livrer les fichiers"],indicateurs:[],dashboard:{agendaTitle:"Montage",focusTitle:"Livraisons",agenda:[],focus:[]}},
  {
    key: "realisateur",
    label: "Réalisateur",
    description: "Préparation technique des séquences, coordination du plateau et conduite du direct.",
    missions: ["Contrôler les éléments du conducteur", "Coordonner les lancements", "Signaler les incidents du direct"],
    indicateurs: [{ label: "Séquences à préparer", value: "À suivre" }, { label: "Éléments manquants", value: "À vérifier" }],
    dashboard: {
      agendaTitle: "Préparation réalisation",
      focusTitle: "État du conducteur",
      agenda: [
        { time: "17:00", title: "Préparation du plateau", detail: "Vérifier les médias, invités, duplex et éléments graphiques.", state: "en_cours" },
        { time: "19:00", title: "Répétition technique", detail: "Confirmer les enchaînements et les consignes de régie.", state: "a_venir" },
      ],
      focus: [
        { label: "Éléments à vérifier", value: "À suivre", detail: "Médias et dépendances techniques" },
        { label: "Prochain direct", value: "19:30", detail: "Conducteur actif" },
      ],
    },
  },
  {
    key: "community_manager",
    label: "Community manager",
    description:
      "Présence sur les réseaux du groupe, diffusion des contenus, modération et suivi de l'audience digitale.",
    missions: [
      "Publier les extraits du JT sur YouTube et Facebook",
      "Modérer les commentaires des derniers lives",
      "Préparer le planning social de la semaine",
    ],
    indicateurs: [
      { label: "Publications planifiées", value: "18" },
      { label: "Commentaires à modérer", value: "62" },
    ],
    dashboard: {
      agendaTitle: "Animation des réseaux",
      focusTitle: "Audience & modération",
      agenda: [
        { time: "09:00", title: "Veille des conversations", detail: "Repérer les questions récurrentes et signaler les sujets sensibles.", state: "termine" },
        { time: "12:30", title: "Publication des extraits", detail: "Programmer les meilleurs moments du JT sur les réseaux.", state: "en_cours" },
        { time: "15:00", title: "Modération des directs", detail: "Traiter les commentaires et faire remonter les alertes.", state: "a_venir" },
      ],
      focus: [
        { label: "Commentaires à modérer", value: "62", detail: "Facebook, YouTube et Instagram" },
        { label: "Publications planifiées", value: "18", detail: "Sur le calendrier éditorial" },
      ],
    },
  },
  {
    key: "presentateur",
    label: "Présentateurs",
    description:
      "Préparation des émissions, notes de plateau et compte à rebours avant antenne.",
    missions: [
      "Relire le conducteur du JT",
      "Valider le déroulé avec le réalisateur",
      "Préparer les interviews en plateau",
    ],
    indicateurs: [
      { label: "Émissions à présenter", value: "3" },
      { label: "Interviews prévues", value: "2" },
    ],
    dashboard: {
      agendaTitle: "Préparation antenne",
      focusTitle: "Prochain passage",
      agenda: [
        { time: "10:00", title: "Préparation des interviews", detail: "Relire les profils invités et préparer les questions clés.", state: "termine" },
        { time: "17:30", title: "Répétition en plateau", detail: "Valider les lancements et le rythme avec la réalisation.", state: "en_cours" },
        { time: "19:15", title: "Prise d'antenne", detail: "Dernier point oreillette avant le journal de 19h30.", state: "a_venir" },
      ],
      focus: [
        { label: "Émissions à présenter", value: "3", detail: "Au programme aujourd'hui" },
        { label: "Interviews prévues", value: "2", detail: "Invités en plateau" },
      ],
    },
  },
  {
    key: "maquilleuse",
    label: "Maquilleuses",
    description:
      "Planning de maquillage et coiffure des intervenants et présentateurs avant chaque passage à l'antenne.",
    missions: [
      "Maquiller les invités du Grand Matin",
      "Préparer la loge du présentateur du JT",
      "Réassortir la trousse de plateau",
    ],
    indicateurs: [
      { label: "Passages maquillage (jour)", value: "14" },
      { label: "Prochain passage", value: "08:15" },
    ],
    dashboard: {
      agendaTitle: "Planning des loges",
      focusTitle: "Préparation plateau",
      agenda: [
        { time: "07:45", title: "Grand Matin", detail: "Préparer les présentateurs et les premiers invités.", state: "termine" },
        { time: "08:15", title: "Prochain passage maquillage", detail: "Retouches avant l'installation sur le plateau.", state: "en_cours" },
        { time: "18:30", title: "Loge du journal", detail: "Préparer le poste et réassortir la trousse de plateau.", state: "a_venir" },
      ],
      focus: [
        { label: "Passages maquillage", value: "14", detail: "Intervenants prévus aujourd'hui" },
        { label: "Prochaine loge", value: "08:15", detail: "Présentateur du Grand Matin" },
      ],
    },
  },
  {
    key: "regie_son_image",
    label: "Régie son et image",
    description:
      "Régie image, son et lumière : sources caméras, console de mixage et réglages des plateaux.",
    missions: [
      "Vérifier les 4 sources SDI avant le direct",
      "Régler les niveaux audio des invités",
      "Contrôler l'éclairage du Studio A",
    ],
    indicateurs: [
      { label: "Sources actives", value: "4 / 4" },
      { label: "Plateaux prêts", value: "2 / 3" },
    ],
    dashboard: {
      agendaTitle: "Contrôle technique",
      focusTitle: "État de la régie",
      agenda: [
        { time: "08:00", title: "Vérification des sources SDI", detail: "Contrôler les caméras et la continuité du signal vidéo.", state: "termine" },
        { time: "17:00", title: "Test son et éclairage", detail: "Régler les micros invités et contrôler le Studio A.", state: "en_cours" },
        { time: "19:00", title: "Mise en configuration direct", detail: "Armer les sources et confirmer le retour antenne.", state: "a_venir" },
      ],
      focus: [
        { label: "Sources actives", value: "4 / 4", detail: "Caméras et retours vidéo" },
        { label: "Plateaux prêts", value: "2 / 3", detail: "Studio A à finaliser" },
      ],
    },
  },
  {
    key: "secretariat",
    label: "Secrétariat",
    description:
      "Courrier, agendas de la direction, réservations de salles et coordination administrative.",
    missions: [
      "Confirmer les rendez-vous du directeur",
      "Enregistrer le courrier entrant",
      "Réserver la salle de conférence",
    ],
    indicateurs: [
      { label: "Courriers traités", value: "7" },
      { label: "Rendez-vous du jour", value: "5" },
    ],
    dashboard: {
      agendaTitle: "Agenda administratif",
      focusTitle: "À traiter aujourd'hui",
      agenda: [
        { time: "08:30", title: "Courrier entrant", detail: "Enregistrer et distribuer les courriers reçus.", state: "termine" },
        { time: "10:00", title: "Rendez-vous de la direction", detail: "Confirmer les participants et préparer les dossiers.", state: "en_cours" },
        { time: "14:00", title: "Salle de conférence", detail: "Vérifier la réservation et la mise en place de la réunion.", state: "a_venir" },
      ],
      focus: [
        { label: "Rendez-vous du jour", value: "5", detail: "Agenda de la direction" },
        { label: "Courriers traités", value: "7", detail: "Enregistrés aujourd'hui" },
      ],
    },
  },
  {
    key: "juriste",
    label: "Juristes",
    description:
      "Conformité juridique des contenus, contrats avec les intervenants, droits d'image et veille réglementaire.",
    missions: [
      "Relire les contrats des nouveaux intervenants",
      "Vérifier les droits d'image des reportages",
      "Suivre les mises en demeure en cours",
    ],
    indicateurs: [
      { label: "Contrats à signer", value: "3" },
      { label: "Dossiers ouverts", value: "6" },
    ],
    dashboard: {
      agendaTitle: "Dossiers juridiques",
      focusTitle: "Échéances & conformité",
      agenda: [
        { time: "09:00", title: "Relecture des contrats", detail: "Vérifier les clauses des nouveaux intervenants.", state: "termine" },
        { time: "13:30", title: "Droits d'image", detail: "Confirmer les autorisations liées aux reportages à diffuser.", state: "en_cours" },
        { time: "16:00", title: "Suivi des mises en demeure", detail: "Mettre à jour les dossiers et préparer les réponses nécessaires.", state: "a_venir" },
      ],
      focus: [
        { label: "Contrats à signer", value: "3", detail: "En attente de validation" },
        { label: "Dossiers ouverts", value: "6", detail: "En cours de suivi" },
      ],
    },
  },
  {
    key: "documentaliste",
    label: "Documentaliste",
    description: "Indexation, contrôle des métadonnées, droits et recherche des contenus d’archives.",
    missions: ["Indexer les contenus diffusés", "Vérifier les métadonnées et les droits", "Proposer des archives aux équipes"],
    indicateurs: [{ label: "Contenus à indexer", value: "À suivre" }, { label: "Droits à vérifier", value: "À suivre" }],
    dashboard: {
      agendaTitle: "Indexation documentaire",
      focusTitle: "Qualité des archives",
      agenda: [
        { time: "09:00", title: "Indexer les contenus diffusés", detail: "Compléter les personnes, thèmes, pays, formats et droits.", state: "en_cours" },
        { time: "15:00", title: "Recherche pour la rédaction", detail: "Retrouver et proposer les archives utiles aux sujets en cours.", state: "a_venir" },
      ],
      focus: [
        { label: "Archives à compléter", value: "À suivre", detail: "Métadonnées et droits d’utilisation" },
        { label: "Catalogue", value: "Recherche", detail: "Réutilisation documentée des contenus" },
      ],
    },
  },
  {
    key: "pole_innovation_tech",
    label: "Pôle innovation et tech",
    description:
      "Infrastructure, encodeurs et signal, développement de TV+A OS et projets d'innovation du groupe.",
    missions: [
      "Surveiller le signal satellite et les encodeurs",
      "Déployer la mise à jour de TV+A OS",
      "Tester la connexion LiveU du terrain",
    ],
    indicateurs: [
      { label: "Incidents ouverts", value: "2" },
      { label: "Signal satellite", value: "96 %" },
    ],
    dashboard: {
      agendaTitle: "Opérations techniques",
      focusTitle: "Infrastructure & signal",
      agenda: [
        { time: "08:00", title: "Surveillance du signal", detail: "Contrôler les encodeurs et la diffusion satellite.", state: "termine" },
        { time: "11:00", title: "Déploiement TV+A OS", detail: "Suivre la mise à jour et vérifier les services après déploiement.", state: "en_cours" },
        { time: "15:30", title: "Test de la liaison LiveU", detail: "Valider la connexion terrain avant le prochain direct.", state: "a_venir" },
      ],
      focus: [
        { label: "Incidents ouverts", value: "2", detail: "À suivre par l'équipe" },
        { label: "Signal satellite", value: "96 %", detail: "Disponibilité actuelle" },
      ],
    },
  },
];

export const ROLE_BY_KEY = Object.fromEntries(
  ROLES.map((r) => [r.key, r]),
) as Record<RoleKey, RoleConfig>;
