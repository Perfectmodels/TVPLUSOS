// Répertoire fourni par la rédaction, recensement du 9 novembre 2026.
// Ces références ne constituent pas des comptes ni des affectations métier.
export const EDITORIAL_CATEGORIES = [
  { name: "Politique", description: "Gouvernement, institutions, partis, élections" },
  { name: "Économie", description: "Finances, entreprises, investissements, emploi" },
  { name: "Société", description: "Vie quotidienne, infrastructures, conditions de vie" },
  { name: "Culture", description: "Patrimoine, arts, musique, événements culturels" },
  { name: "Sport", description: "Football, compétitions, sportifs gabonais" },
  { name: "Santé", description: "Hôpitaux, prévention, vaccination, médecine" },
  { name: "Éducation", description: "Écoles, universités, examens, formation" },
  { name: "Environnement", description: "Climat, biodiversité, forêts, écologie" },
  { name: "International", description: "Diplomatie, Afrique et reste du monde" },
  { name: "Justice", description: "Tribunaux, procédures judiciaires, affaires pénales" },
  { name: "Faits divers", description: "Accidents, incendies, criminalité, incidents" },
] as const;

export const EDITORIAL_SHOWS = [
  { name: "Info du Week", description: "Information" },
  { name: "Mid'Info de la semaine", description: "Information" },
  { name: "Le Direct de l'Infos", description: "Actualité en direct" },
  { name: "Cent Vingt Minutes d'Infos", description: "Magazine d'information" },
  { name: "Restez avec l'Actu du Soir", description: "Actualité" },
  { name: "On vient chez vous", description: "Proximité et terrain" },
  { name: "À Cœur Ouvert du Samedi", description: "Entretien" },
  { name: "Le Débat d'Afrique", description: "Débat" },
] as const;

export const EDITORIAL_PEOPLE = [
  { name: "Youssouf Mboumba", description: "Chroniqueur et présentateur de Mid'Info", period: "2024–2026" },
  { name: "Pasteur Obiang", description: "Animateur du Débat du Soir", period: "Décembre 2024" },
  { name: "Sydella Nymane", description: "Animatrice du Débat du Soir", period: "Décembre 2024" },
  { name: "Ornelia Lebomo", description: "Journaliste, reportage terrain", period: "2026" },
  { name: "Noemi Kim", description: "Signature rédactionnelle sur le site", period: "Février 2026" },
  { name: "Pamphil", description: "Signature d'articles ; nom complet non établi", period: "2026" },
] as const;

export const EDITORIAL_FORMATS = [
  { name: "Alerte Info", description: "Annonce d'une information importante", origin: "Format général / repéré publiquement" },
  { name: "Reportage", description: "Sujet filmé sur le terrain", origin: "Format général / repéré publiquement" },
  { name: "TV+ 60 sec", description: "Actualité en vidéo courte", origin: "Format général / repéré publiquement" },
  { name: "Interview", description: "Questions-réponses avec un invité", origin: "Format général / repéré publiquement" },
  { name: "Débat", description: "Confrontation de points de vue", origin: "Format général / repéré publiquement" },
  { name: "Podcast", description: "Contenu journalistique audio", origin: "Format général / repéré publiquement" },
  { name: "Ligne rouge", description: "Déclarations et citations", origin: "Format général / repéré publiquement" },
  { name: "Récap", description: "Synthèse des événements", origin: "Format de travail éditorial" },
  { name: "Vrai/Faux", description: "Vérification ou explication d'informations", origin: "Format de travail éditorial" },
  { name: "Sondage TV+", description: "Participation du public", origin: "Format de travail éditorial" },
  { name: "TV+ vous éclaire", description: "Décryptage pédagogique", origin: "Format de travail éditorial" },
  { name: "TV+ le déclic", description: "Contenu de sensibilisation", origin: "Format de travail éditorial" },
  { name: "Ça alors !", description: "Actualités surprenantes", origin: "Format de travail éditorial" },
  { name: "Chiffre du jour", description: "Information chiffrée", origin: "Format de travail éditorial" },
  { name: "Visage de la semaine", description: "Portrait", origin: "Format de travail éditorial" },
  { name: "Info positive", description: "Actualité valorisant une initiative", origin: "Format de travail éditorial" },
] as const;

export const EDITORIAL_OTHER_PROGRAMS = [
  { name: "Le Débat du Soir", description: "Émission mentionnée dans un article de décembre 2024. Présence dans la grille actuelle à confirmer." },
  { name: "Les Audacieux", description: "Programme mentionné sur l’accueil dans un espace associé à CK2. Rattachement à la grille TV+ Afrique à vérifier." },
] as const;
