// Professional assignment and actual attendance are independent.
export function isConferenceJournalist(roles: unknown, primary?: unknown): boolean {
  const isJournalist = (role: unknown) => role === "journaliste" || role === "correspondant";
  return isJournalist(primary) || (Array.isArray(roles) && roles.some(isJournalist));
}
export const ATTENDANCE_LABELS: Record<string, string> = {
  invite: "Attendu", confirme: "Confirmé", present: "Présent", absent: "Absent", excuse: "Excusé",
  non_inscrit: "Non inscrit",
};
export type ConferenceJournalist = { id: string; nom: string; roleMetier: string | null; roleMetiers: string[]; role: string };
export function conferenceJournalistCandidates(
  users: ConferenceJournalist[], participants: { id: string; attendance: string }[],
  manager: boolean, userId: string | null,
) {
  const attendance = new Map(participants.map(p => [p.id, p.attendance]));
  return users
    .filter(u => u.role !== "en_attente" && isConferenceJournalist(u.roleMetiers, u.roleMetier))
    .map(u => ({ id: u.id, nom: u.nom, attendance: attendance.get(u.id) ?? "non_inscrit" }))
    .filter(p => manager || (p.id === userId && p.attendance === "present"))
    .sort((a, b) => (a.attendance === "present" ? 0 : 1) - (b.attendance === "present" ? 0 : 1) || a.nom.localeCompare(b.nom, "fr"));
}
