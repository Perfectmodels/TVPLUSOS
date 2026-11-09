export const DIGITAL_TRANSITIONS: Record<string, readonly string[]> = {
  brouillon: ["en_preparation", "a_valider"],
  en_preparation: ["brouillon", "a_valider"],
  a_valider: ["validee", "refusee", "brouillon"],
  validee: ["programmee", "publiee", "archivee"],
  programmee: ["publiee", "a_valider", "archivee"],
  publiee: ["archivee"], refusee: ["brouillon"], archivee: [],
};

export const DIGITAL_CHECKS = [
  { key: "source", label: "Source et faits vérifiés" },
  { key: "rights", label: "Droits de réutilisation et restrictions vérifiés" },
  { key: "text", label: "Titre, texte et orthographe relus" },
  { key: "media", label: "Visuels, son et sous-titres contrôlés si présents" },
  { key: "identity", label: "Identités, citations et logos respectés" },
  { key: "platform", label: "Format et destination contrôlés" },
  { key: "schedule", label: "Date, liens et consignes de diffusion contrôlés" },
] as const;

export const DIGITAL_TEMPLATES = [
  ["Alerte info", "Fait confirmé :\nLieu et date :\nSource :\nCe que l’on sait :"],
  ["TV+ en 60 secondes", "Accroche :\nLes trois faits essentiels :\nConclusion :\nSource :"],
  ["TV+ vous éclaire", "La question :\nLe contexte :\nL’explication :\nSources :"],
  ["Verbatim", "Citation exacte :\nAuteur :\nContexte et date :\nSource :"],
  ["Récap", "À retenir :\n1. \n2. \n3. \nSources :"],
  ["Vrai / Faux", "Affirmation :\nVérification :\nÉléments de preuve :\nConclusion :\nSources :"],
  ["Chiffre du jour", "Chiffre et unité :\nPériode :\nCe qu’il signifie :\nSource :"],
  ["Info positive", "L’initiative :\nSon impact :\nLieu et date :\nSource :"],
  ["Ça alors", "Le fait insolite :\nContexte :\nVérification et source :"],
  ["Reportage", "Angle :\nIntroduction :\nFaits et témoignages :\nConclusion :\nSources :"],
  ["Visage de la semaine", "Nom et fonction :\nParcours :\nPourquoi ce portrait :\nCitation :\nSources et droits :"],
] as const;

export function digitalDay(value: string) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(value));
}

export function digitalCounts(items: { status: string }[]) {
  return {
    preparation: items.filter((item) => ["brouillon", "en_preparation", "refusee"].includes(item.status)).length,
    validation: items.filter((item) => item.status === "a_valider").length,
    scheduled: items.filter((item) => item.status === "programmee").length,
    published: items.filter((item) => item.status === "publiee").length,
  };
}
