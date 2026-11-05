import { create } from "zustand";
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

const heureMaintenant = () =>
  new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });

const aujourdhui = () => new Date().toLocaleDateString("en-CA");

const errorMessage = (e: unknown) => (e instanceof Error ? e.message : String(e));

export const useTeamStore = create<TeamState>((set, get) => ({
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
    const { data, error } = await supabase
      .from("membres")
      .insert(m)
      .select()
      .single();
    if (error) return set({ error: error.message });
    set((s) => ({ members: [...s.members, toMember(data as MembreRow)] }));
  },

  updateMember: async (id, patch) => {
    if (!supabase) {
      set((s) => ({
        members: s.members.map((m) => (m.id === id ? { ...m, ...patch } : m)),
      }));
      return;
    }
    const { error } = await supabase.from("membres").update(patch).eq("id", id);
    if (error) return set({ error: error.message });
    set((s) => ({
      members: s.members.map((m) => (m.id === id ? { ...m, ...patch } : m)),
    }));
  },

  removeMember: async (id) => {
    if (supabase) {
      const { error } = await supabase.from("membres").delete().eq("id", id);
      if (error) return set({ error: error.message });
    }
    set((s) => ({ members: s.members.filter((m) => m.id !== id) }));
  },

  pointer: async (id, type) => {
    const valeur = heureMaintenant();
    set((s) => ({
      pointages: {
        ...s.pointages,
        [id]: { ...s.pointages[id], [type]: valeur },
      },
    }));
    if (!supabase) return;
    try {
      const { error } = await supabase.from("pointages").upsert(
        { membre_id: id, jour: aujourdhui(), [type]: valeur },
        { onConflict: "membre_id,jour" },
      );
      if (error) throw error;
    } catch (e) {
      set({ error: errorMessage(e) });
      await get().load();
    }
  },
}));
