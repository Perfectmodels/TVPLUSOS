// PHP source: database/seeders/EmissionCatalogSeeder.php (eight entries).
// Defaults are editorial proposals, not a verified broadcast schedule.
type Kind = "news" | "magazine" | "interview" | "debate" | "live";
type SlotType = "lancement" | "reportage" | "duplex" | "chronique" | "plateau" | "interview";
export type TemplateSlot = { title: string; subject_type: SlotType; duration_seconds: number };
type Part = readonly [string, SlotType, number];

export const CONDUCTOR_TEMPLATES: readonly { id: string; name: string; minutes: number; kind: Kind; source: "php" | "additional" }[] = [
  { id: "info-du-week", name: "Info du Week", minutes: 90, kind: "magazine", source: "php" },
  { id: "mid-info-de-la-semaine", name: "Mid’Info de la semaine", minutes: 180, kind: "news", source: "php" },
  { id: "le-direct-de-l-infos", name: "Le direct de l’infos", minutes: 720, kind: "live", source: "php" },
  { id: "cent-vingt-minutes-d-infos", name: "Cent vingt minutes d’infos", minutes: 120, kind: "news", source: "php" },
  { id: "restez-avec-l-actu-du-soir", name: "Restez avec l’actu du soir", minutes: 90, kind: "news", source: "php" },
  { id: "on-vient-chez-vous", name: "On vient chez vous", minutes: 45, kind: "magazine", source: "php" },
  { id: "a-coeur-ouvert-du-samedi", name: "À cœur ouvert du samedi", minutes: 90, kind: "interview", source: "php" },
  { id: "le-debat-d-afrique", name: "Le débat d’Afrique", minutes: 90, kind: "debate", source: "php" },
  { id: "parlons-en", name: "Parlons-en", minutes: 45, kind: "debate", source: "additional" },
  { id: "le-12-45", name: "Le 12’45", minutes: 45, kind: "news", source: "additional" },
];
export const DURATION_PRESETS = [15, 30, 45, 60, 90, 120, 180, 360, 720] as const;

const opening: Part = ["Générique, accueil et titres", "lancement", 4];
const closing: Part = ["Que retenir ? Synthèse et clôture", "plateau", 4];
const dossier = (n: number): Part[] => [
  [`Dossier ${n} — lancement et contexte`, "lancement", 3],
  [`Dossier ${n} — reportage`, "reportage", 5],
  [`Dossier ${n} — duplex terrain`, "duplex", 5],
  [`Dossier ${n} — invité / débat plateau`, "plateau", 12],
  [`Dossier ${n} — que retenir ?`, "chronique", 3],
  [`Dossier ${n} — retour terrain et transition`, "duplex", 3],
];

function getParts(kind: Kind, minutes: number): Part[] {
  if (kind === "live" || minutes > 240) {
    const hours = Math.ceil(minutes / 60);
    return Array.from({ length: hours }, (_, i): Part[] => [
      [`Heure ${i+1} — titres et point d’actualité`, "lancement", 5],
      [`Heure ${i+1} — reportages`, "reportage", 10],
      [`Heure ${i+1} — duplex terrain`, "duplex", 8],
      [`Heure ${i+1} — dossier et invité plateau`, "plateau", 20],
      [`Heure ${i+1} — décryptage`, "chronique", 12],
      [`Heure ${i+1} — synthèse, pause et transition`, "plateau", 5],
    ]).flat();
  }
  if (kind === "news") {
    const count = minutes >= 120 ? 3 : minutes >= 60 ? 2 : 1;
    return [opening, ...Array.from({length:count}, (_,i)=>dossier(i+1)).flat(), ["Brèves et rappel des titres", "chronique", 5], closing];
  }
  if (kind === "debate") return [opening, ["Contexte du dossier — reportage", "reportage", 6], ["Présentation des invités", "plateau", 4], ["Débat — première partie", "plateau", 20], ["Duplex / réactions du terrain", "duplex", 7], ["Débat — seconde partie", "plateau", 20], ["Questions du public", "interview", 8], closing];
  if (kind === "interview") return [opening, ["Portrait de l’invité — reportage", "reportage", 6], ["Entretien — parcours", "interview", 20], ["Entretien — dossier principal", "interview", 25], ["Questions et réactions", "interview", 12], ["Le mot de la fin", "plateau", 5], closing];
  return [opening, ["Dossier de proximité — lancement", "lancement", 4], ["Reportage sur le terrain", "reportage", 10], ["Duplex / témoignages", "duplex", 8], ["Entretien avec un invité", "interview", 14], ["Deuxième reportage / initiative", "reportage", 10], ["Décryptage et perspectives", "chronique", 6], closing];
}

export function buildConductorTemplate(id: string, minutes: number): TemplateSlot[] {
  const template = CONDUCTOR_TEMPLATES.find((item) => item.id === id);
  if (!template || !Number.isInteger(minutes) || minutes < 10 || minutes > 720) throw new Error("Modèle ou durée invalide.");
  const parts = getParts(template.kind, minutes);
  const weight = parts.reduce((sum, part) => sum + part[2], 0);
  let cumulative = 0;
  let assigned = 0;
  return parts.map(([title, subject_type, amount]) => {
    cumulative += amount;
    const end = Math.round(cumulative * minutes * 60 / weight);
    const duration_seconds = end - assigned;
    assigned = end;
    return { title, subject_type, duration_seconds };
  });
}
