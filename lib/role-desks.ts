import type {RoleKey} from "./types";
export const ROLE_DESKS:Record<RoleKey,[string,string,...string[]]>={
  "directeur_information": [
    "Pilotage de l’information",
    "Arbitrez les priorités et contrôlez les éditions avant diffusion.",
    "/production/supervision",
    "/redaction?tab=decisions",
    "/redaction?tab=conferences",
    "/redaction/suivi",
    "/production/conducteurs",
    "/rapports",
    "/rapports/web",
    "/rapports/journalistes",
    "/veille",
    "/cms"
  ],
  "president_directeur_general": [
    "Direction générale",
    "Suivez les résultats, les alertes et les décisions de direction.",
    "/rapports",
    "/rapports/web",
    "/production/supervision",
    "/production/emissions",
    "/redaction?tab=decisions"
  ],
  "redacteur_en_chef": [
    "Conférence et ligne éditoriale",
    "Répartissez les sujets et vérifiez leur avancement avant le bouclage.",
    "/redaction?tab=conferences",
    "/redaction/suivi",
    "/redaction?tab=missions",
    "/production/supervision",
    "/production/conducteurs",
    "/redaction?tab=decisions",
    "/redaction/repertoire",
    "/veille"
  ],
  "chef_edition": [
    "Préparation de l’édition",
    "Construisez le conducteur et préparez le passage en régie.",
    "/production/conducteurs",
    "/production/edition",
    "/production/invites",
    "/production/regie",
    "/production/presentateur",
    "/production/supervision",
    "/redaction?tab=conferences",
    "/redaction?tab=missions"
  ],
  "journaliste": [
    "Reportages et sujets",
    "Retrouvez vos affectations et suivez vos sujets jusqu’à la diffusion.",
    "/redaction?tab=missions",
    "/redaction/suivi",
    "/production/edition",
    "/cms",
    "/veille"
  ],
  "correspondant": [
    "Correspondance terrain",
    "Préparez vos remontées du terrain et transmettez vos sujets à la rédaction.",
    "/redaction/suivi",
    "/redaction?tab=missions",
    "/production/edition",
    "/cms",
    "/veille"
  ],
  "monteur":["Montage","Suivez vos travaux de montage."],
  "realisateur": [
    "Conduite du direct",
    "Vérifiez l’ordre des séquences et coordonnez le passage à l’antenne.",
    "/production/regie",
    "/production/edition"
  ],
  "community_manager": [
    "Diffusion numérique",
    "Planifiez les publications et suivez les contenus à relayer.",
    "/numerique/planning",
    "/numerique",
    "/veille",
    "/redaction/suivi",
    "/archives"
  ],
  "presentateur": [
    "Préparation antenne",
    "Relisez vos textes et préparez les échanges avec les invités et le public.",
    "/production/presentateur",
    "/production/public",
    "/production/invites",
    "/production/scanner/plateau"
  ],
  "maquilleuse": [
    "Préparation des invités",
    "Vérifiez les arrivées et validez le passage au maquillage.",
    "/production/scanner/maquillage",
    "/production/invites",
    "/equipes"
  ],
  "regie_son_image": [
    "Son, image et plateau",
    "Suivez les vérifications techniques et confirmez les entrées en plateau.",
    "/production/scanner/plateau",
    "/production/invites",
    "/equipes"
  ],
  "secretariat": [
    "Accueil et rendez-vous",
    "Organisez les rendez-vous, les courriers et les réservations de salles.",
    "/production/invites",
    "/production/scanner/accueil",
    "/equipes"
  ],
  "juriste": [
    "Dossiers juridiques",
    "Suivez les contrats, les droits à l’image et les échéances juridiques.",
    "/redaction?tab=decisions",
    "/redaction?tab=missions",
    "/equipes"
  ],
  "documentaliste": [
    "Fonds documentaire",
    "Contrôlez les droits et les demandes de recherche documentaire.",
    "/archives",
    "/redaction?tab=missions",
    "/equipes"
  ],
  "pole_innovation_tech": [
    "Suivi technique",
    "Priorisez les incidents et coordonnez les interventions de l’équipe.",
    "/redaction?tab=missions",
    "/equipes",
    "/redaction?tab=decisions"
  ]
};

