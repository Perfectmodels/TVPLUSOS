export type ControlFilter = "sujets" | "emissions" | "validations" | "collaborateurs" | "retards" | "incidents";
export type ControlRecord = { id: string; title: string; status: string; date: string | null; href: string };
export type ControlGroup = { key: string; label: string; filter: ControlFilter; total: number | null; items: ControlRecord[]; error?: string };
export type ControlSnapshot = {
  generatedAt: string; date: string; groups: ControlGroup[]; collaborators: number | null;
  inventory?: { accounts:number|null; editions:number|null; sequences:number|null; messages:number|null };
  pipeline: { label: string; value: number | null }[];
};
export const CONTROL_FILTERS: { value: ControlFilter; label: string }[] = [
  { value: "sujets", label: "Sujets actifs" }, { value: "emissions", label: "Émissions à venir" },
  { value: "validations", label: "Validations en attente" }, { value: "collaborateurs", label: "Accès à valider" },
  { value: "retards", label: "Retards" }, { value: "incidents", label: "Incidents" },
];
export function groupTotal(groups: ControlGroup[], filter: ControlFilter): number | null {
  const relevant = groups.filter((group) => group.filter === filter);
  if (!relevant.length || relevant.some((group) => group.total === null)) return null;
  return relevant.reduce((sum, group) => sum + (group.total ?? 0), 0);
}
export const CONTROL_GROUP_KEYS = ["production", "redaction", "emissions", "validation_production", "validation_cms", "validation_digital", "acces", "retard_missions", "retard_taches", "retard_metiers", "incidents", "recherche_comptes", "recherche_cms", "recherche_emissions", "recherche_sujets"] as const;

export type ServiceCheck = { key: string; name: string; status: "ok" | "attention" | "non_verifie"; detail: string };

export function isStoredControlFilters(value: unknown): value is { filter: string; group: string; date: string; q: string; sort: string } {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  return typeof row.filter === "string" && ["all", ...CONTROL_FILTERS.map((entry) => entry.value)].includes(row.filter) &&
    typeof row.group === "string" && (row.group === "" || CONTROL_GROUP_KEYS.some((key) => key === row.group)) &&
    typeof row.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(row.date) &&
    typeof row.q === "string" && row.q.length <= 100 && typeof row.sort === "string" && ["date", "title"].includes(row.sort);
}
