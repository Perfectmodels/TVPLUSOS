import { create } from "zustand";
import { authenticatedRequest } from "@/lib/api-client";
import { seedMembers } from "./seed";
import { supabase } from "./supabase";
import {
  isRoleKey,
  normalizeRoleMetiers,
  type AppRole,
  type Member,
  type Pointage,
  type RoleKey,
  type Statut,
} from "./types";

export type NewMember = Omit<Member, "id">;

type TeamState = {
  members: Member[];
  pointages: Record<string, Pointage>;
  loaded: boolean;
  error: string | null;
  appRole: AppRole | null;
  roleMetier: RoleKey | null;
  roleMetiers: RoleKey[];
  userId: string | null;
  nomUtilisateur: string;
  load: () => Promise<void>;
  addMember: (m: NewMember) => Promise<void>;
  updateMember: (id: string, patch: Partial<NewMember>) => Promise<void>;
  removeMember: (id: string) => Promise<void>;
  pointer: (id: string, type: "arrivee" | "depart") => Promise<void>;
};

type MembreRow = {
  id: string;
  nom: string;
  email: string;
  telephone: string;
  role: RoleKey;
  statut: Statut;
};

type PointageRow = {
  membre_id: string;
  arrivee: string | null;
  depart: string | null;
};

const toMember = (r: MembreRow): Member => ({
  id: r.id,
  nom: r.nom,
  email: r.email,
  telephone: r.telephone,
  role: r.role,
  statut: r.statut,
});

export const canManage = (role: AppRole | null) => role === "admin" || role === "rh";

const hhmm = (t: string | null | undefined) => (t ? t.slice(0, 5) : undefined);

const aujourdhui = () => new Date().toLocaleDateString("en-CA");

const errorMessage = (e: unknown) => (e instanceof Error ? e.message : String(e));

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isMembreRow = (value: unknown): value is MembreRow =>
  isRecord(value) && typeof value.id === "string" && typeof value.nom === "string" &&
  typeof value.email === "string" && typeof value.telephone === "string" &&
  isRoleKey(value.role) && (value.statut === "actif" || value.statut === "conge" || value.statut === "inactif");

export const useTeamStore = create<TeamState>((set) => ({
  members: seedMembers,
  pointages: {},
  loaded: !supabase,
  error: null,
  appRole: null,
  roleMetier: null,
  roleMetiers: [],
  userId: null,
  nomUtilisateur: "",

  load: async () => {
    if (!supabase) return;
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) {
      set({ appRole: null, roleMetier: null, roleMetiers: [], userId: null, loaded: true });
      return;
    }
    const profil = await supabase
      .from("profiles")
      .select("nom, role, role_metier, role_metiers")
      .eq("id", auth.user.id)
      .single();
    if (profil.error) {
      set({ error: profil.error.message, loaded: true });
      return;
    }
    const role = profil.data.role as AppRole;
    const roleMetiers = normalizeRoleMetiers(profil.data.role_metiers, profil.data.role_metier);
    const roleMetier = isRoleKey(profil.data.role_metier)
      ? profil.data.role_metier
      : roleMetiers[0] ?? null;
    set({
      appRole: role,
      roleMetier,
      roleMetiers,
      userId: auth.user.id,
      nomUtilisateur: profil.data.nom,
      loaded: true,
    });
    if (role === "en_attente") return;

    const [membres, pointages] = await Promise.all([
      supabase.from("membres").select("*").order("nom"),
      supabase
        .from("pointages")
        .select("membre_id, arrivee, depart")
        .eq("jour", aujourdhui()),
    ]);
    const err = membres.error ?? pointages.error;
    if (err) {
      set({ error: err.message, loaded: true });
      return;
    }
    set({
      members: (membres.data as MembreRow[]).map(toMember),
      pointages: Object.fromEntries(
        (pointages.data as PointageRow[]).map((r) => [
          r.membre_id,
          { arrivee: hhmm(r.arrivee), depart: hhmm(r.depart) },
        ]),
      ),
      loaded: true,
      error: null,
    });
  },

  addMember: async (m) => {
    if (!supabase) {
      set((s) => ({ members: [...s.members, { ...m, id: `m-${Date.now()}` }] }));
      return;
    }
    try {
      const payload = await authenticatedRequest("/api/admin/members", {
        method: "POST",
        body: JSON.stringify(m),
      });
      const row = isRecord(payload) ? payload.member : null;
      if (!isMembreRow(row)) throw new Error("Le serveur n’a pas confirmé la création du membre.");
      set((s) => ({ members: [...s.members, toMember(row)] }));
    } catch (error) {
      set({ error: errorMessage(error) });
      throw error;
    }
  },

  updateMember: async (id, patch) => {
    if (!supabase) {
      set((s) => ({
        members: s.members.map((m) => (m.id === id ? { ...m, ...patch } : m)),
      }));
      return;
    }
    try {
      const payload = await authenticatedRequest(`/api/admin/members/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: JSON.stringify(patch),
      });
      const row = isRecord(payload) ? payload.member : null;
      if (!isMembreRow(row)) throw new Error("Le serveur n’a pas confirmé la modification du membre.");
      set((s) => ({ members: s.members.map((member) => member.id === id ? toMember(row) : member) }));
    } catch (error) {
      set({ error: errorMessage(error) });
    }
  },

  removeMember: async (id) => {
    if (supabase) {
      try {
        await authenticatedRequest(`/api/admin/members/${encodeURIComponent(id)}`, { method: "DELETE" });
      } catch (error) {
        set({ error: errorMessage(error) });
        throw error;
      }
    }
    set((s) => ({ members: s.members.filter((m) => m.id !== id) }));
  },

  pointer: async (id, type) => {
    if (!supabase) {
      const valeur = new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
      set((s) => ({ pointages: { ...s.pointages, [id]: { ...s.pointages[id], [type]: valeur } } }));
      return;
    }
    try {
      const payload = await authenticatedRequest("/api/admin/pointages", {
        method: "POST",
        body: JSON.stringify({ memberId: id, action: type }),
      });
      const row = isRecord(payload) ? payload.pointage : null;
      if (!isRecord(row) || typeof row.membre_id !== "string") throw new Error("Le serveur n’a pas confirmé le pointage.");
      const membreId = row.membre_id;
      const arrivee = hhmm(row.arrivee as string | null);
      const depart = hhmm(row.depart as string | null);
      set((s) => ({
        pointages: {
          ...s.pointages,
          [membreId]: { arrivee, depart },
        },
      }));
    } catch (e) {
      set({ error: errorMessage(e) });
    }
  },
}));
