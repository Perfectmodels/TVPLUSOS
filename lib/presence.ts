import type { Member, Pointage } from "./types";

export type Presence = "present" | "parti" | "absent" | "conge" | "inactif";

export function presenceOf(m: Member, p?: Pointage): Presence {
  if (m.statut === "conge") return "conge";
  if (m.statut === "inactif") return "inactif";
  if (p?.depart) return "parti";
  if (p?.arrivee) return "present";
  return "absent";
}

export const PRESENCE_STYLE: Record<Presence, { label: string; className: string }> = {
  present: { label: "Présent", className: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  parti: { label: "Parti", className: "bg-slate-100 text-slate-600 ring-slate-200" },
  absent: { label: "Absent", className: "bg-red-50 text-red-600 ring-red-200" },
  conge: { label: "En congé", className: "bg-amber-50 text-amber-700 ring-amber-200" },
  inactif: { label: "Inactif", className: "bg-slate-100 text-slate-500 ring-slate-200" },
};
