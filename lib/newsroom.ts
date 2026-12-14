export const CONTENT_KINDS = [
  { value: "reportage", label: "Reportage" },
  { value: "enquete", label: "Enquête" },
  { value: "cabine", label: "Sujet cabine" },
  { value: "article", label: "Article" },
  { value: "reel", label: "Réel" },
  { value: "no_comment", label: "No comment" },
  { value: "sondage", label: "Sondage" },
  { value: "ca_alors", label: "Ça alors" },
  { value: "question_du_jour", label: "Question du jour" },
  { value: "quiz", label: "Quiz" },
] as const;
export const NEWSROOM_STAGES = [
  { value: "propose", label: "Proposé" },
  { value: "affecte", label: "Affecté" },
  { value: "terrain", label: "Terrain en cours" },
  { value: "retour_terrain", label: "Retour du terrain" },
  { value: "montage", label: "Début du montage" },
  { value: "habillage", label: "Livré pour habillage" },
  { value: "publication", label: "Prêt à publier / présenter" },
  { value: "publie", label: "Publié / présenté" },
] as const;
export type ContentKind = typeof CONTENT_KINDS[number]["value"];
export type NewsroomStage = typeof NEWSROOM_STAGES[number]["value"];
export type NewsroomItem = {
  id: string; title: string; kind: ContentKind; channel: "antenne" | "digital";
  work_date: string; stage: NewsroomStage; proposed_by: string; proposed_at: string;
  assigned_to: string | null; conference_id: string | null; conductor_id: string | null;
  published_url: string; published_at: string | null; version: number;
  decision_status?: "a_arbitrer"|"validee"|"idee"; decision_at?:string|null; proposal_angle?:string; proposal_examples?:string;
};
export type NewsroomEvent = { id: string; item_id: string; stage: NewsroomStage; actor_id: string; occurred_at: string };
export type NewsroomProfile = { id: string; nom: string; role_metier: string | null; role_metiers: string[] };
export function isWorkDate(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
}
export function workDay(value = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos", year: "numeric", month: "2-digit", day: "2-digit" }).format(value);
}
export function nextStage(item: Pick<NewsroomItem, "stage" | "kind" | "channel">): NewsroomStage | null {
  if (item.stage === "publie") return null;
  if (item.stage === "affecte" && (item.kind === "cabine" || item.kind === "article" || ["sondage", "ca_alors", "question_du_jour", "quiz"].includes(item.kind))) return "publication";
  return NEWSROOM_STAGES[NEWSROOM_STAGES.findIndex((stage) => stage.value === item.stage) + 1]?.value ?? null;
}
export function dailyMetrics(profile: NewsroomProfile, items: NewsroomItem[], date: string) {
  const roles = new Set([...(profile.role_metiers ?? []), profile.role_metier]);
  return {
    jri: roles.has("journaliste"), presenter: roles.has("presentateur"),
    proposed: items.filter((item) => item.proposed_by === profile.id && item.channel === "antenne" && item.kind !== "cabine" && workDay(new Date(item.proposed_at)) === date).length,
    assigned: items.filter((item) => item.assigned_to === profile.id && item.work_date === date).length,
    published: items.filter((item) => item.assigned_to === profile.id && item.published_at && workDay(new Date(item.published_at)) === date).length,
    cabin: items.filter((item) => item.assigned_to === profile.id && item.kind === "cabine" && item.published_at && workDay(new Date(item.published_at)) === date).length,
  };
}
