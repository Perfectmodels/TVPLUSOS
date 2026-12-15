import { create } from "zustand";
import { authenticatedRequest } from "@/lib/api-client";
import { seedMembers } from "./seed";
import { supabase } from "./supabase";
import {PRODUCTION_MODULES,normalizeDeniedModules,type ProductionModule} from "./production";
import { withTimeout } from "./async-timeout";
import {
  isRoleKey,
  isAppRole,
  normalizeRoleMetiers,
  type AppRole,
  type Member,
  type Pointage,
  type RoleKey,
  type Statut,
} from "./types";

export type NewMember = Omit<Member, "id" | "matricule" | "fonctionsMetier">;

type TeamState = {
  members: Member[];
  pointages: Record<string, Pointage>;
  loaded: boolean;
  error: string | null;
  appRole: AppRole | null;
  roleMetier: RoleKey | null;
  roleMetiers: RoleKey[];
  deniedModules:ProductionModule[];
  userId: string | null;
  nomUtilisateur: string;
  load: () => Promise<void>;
  reset: () => void;
  addMember: (m: NewMember) => Promise<void>;
  updateMember: (id: string, patch: Partial<NewMember>) => Promise<void>;
  removeMember: (id: string) => Promise<void>;
  pointer: (id: string, type: "arrivee" | "depart") => Promise<void>;
};

type MembreRow = {
  id: string;
  matricule?:string;
  fonctions_metier?:RoleKey[];
  nom: string;
  email: string | null;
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
  matricule:r.matricule,
  fonctionsMetier:normalizeRoleMetiers(r.fonctions_metier,r.role),
  nom: r.nom,
  email: r.email??"",
  telephone: r.telephone,
  role: r.role,
  statut: r.statut,
});

export const canManage = (role: AppRole | null) => role === "admin" || role === "rh";

const hhmm = (t: string | null | undefined) => (t ? t.slice(0, 5) : undefined);

const aujourdhui = () => new Intl.DateTimeFormat("en-CA",{timeZone:"Africa/Libreville",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());

const errorMessage = (e: unknown) => (e instanceof Error ? e.message : String(e));

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isMembreRow = (value: unknown): value is MembreRow =>
  isRecord(value) && typeof value.id === "string" && typeof value.nom === "string" &&
  (typeof value.email === "string" || value.email === null) && typeof value.telephone === "string" &&
  isRoleKey(value.role) && (value.statut === "actif" || value.statut === "conge" || value.statut === "inactif");

let pendingLoad: Promise<void> | null = null;
let loadGeneration = 0;

export const useTeamStore = create<TeamState>((set) => ({
  members: supabase ? [] : seedMembers,
  pointages: {},
  loaded: !supabase,
  error: null,
  appRole: null,
  roleMetier: null,
  roleMetiers: [], deniedModules:[],
  userId: null,
  nomUtilisateur: "",

  reset: () => {
    loadGeneration += 1;
    pendingLoad = null;
    set({ members: [], pointages: {}, appRole: null, roleMetier: null, roleMetiers: [], deniedModules:[], userId: null, nomUtilisateur: "", loaded: false, error: null });
  },

  load: () => {
    if (!supabase) return Promise.resolve();
    if (pendingLoad) return pendingLoad;
    const client = supabase;
    const generation = loadGeneration;
    const safeSet = (state: Partial<TeamState>) => { if (generation === loadGeneration) set(state); };
    pendingLoad = (async () => {
    const { data: auth, error: authError } = await withTimeout(client.auth.getUser(), 12000, "La vérification de session a expiré. Réessayez le chargement.");
    if (authError) throw authError;
    if (!auth.user) {
      safeSet({ appRole: null, roleMetier: null, roleMetiers: [], deniedModules:[], userId: null, members: [], pointages: {}, loaded: true });
      return;
    }
    const profil = await withTimeout(client
      .from("profiles")
      .select("nom, role, role_metier, role_metiers")
      .eq("id", auth.user.id)
      .single(), 12000, "Le profil utilisateur ne répond pas. Réessayez le chargement.");
    if (profil.error) {
      throw new Error(`Profil indisponible : ${profil.error.message}`);
    }
    if (!isAppRole(profil.data.role)) throw new Error("Le niveau d’accès du profil est invalide. Contactez un administrateur.");
    const role = profil.data.role;
    const roleMetiers = normalizeRoleMetiers(profil.data.role_metiers, profil.data.role_metier);
    const roleMetier = isRoleKey(profil.data.role_metier)
      ? profil.data.role_metier
      : roleMetiers[0] ?? null;
    let deniedModules:ProductionModule[]=[];
    if(role!=="admin"&&role!=="en_attente"){
      const permissions=await withTimeout(client.from("account_module_restrictions").select("denied_modules").eq("account_id",auth.user.id).maybeSingle(),12000,"Restrictions indisponibles.");
      if(permissions.error)throw Error("Vérification des restrictions impossible. Réessayez le chargement.");
      deniedModules=normalizeDeniedModules(permissions.data?.denied_modules);
    }
    safeSet({
      deniedModules,
      appRole: role,
      roleMetier,
      roleMetiers,
      userId: auth.user.id,
      nomUtilisateur: profil.data.nom,
      loaded: true,
      error: null,
    });
    if (role === "en_attente") return;

    const [membres, pointages] = await withTimeout(Promise.all([
      client.from("membres").select("id,nom,email,telephone,role,statut,matricule,fonctions_metier").order("nom"),
      client
        .from("pointages")
        .select("membre_id, arrivee, depart")
        .eq("jour", aujourdhui()),
    ]), 12000, "Les équipes et pointages sont temporairement indisponibles.");
    const err = membres.error ?? pointages.error;
    if (err) {
      safeSet({ error: err.message, loaded: true });
      return;
    }
    safeSet({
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
    })().catch((cause: unknown) => {
      safeSet({ loaded: true, deniedModules:[...PRODUCTION_MODULES],error: errorMessage(cause) });
    }).finally(() => { if (generation === loadGeneration) pendingLoad = null; });
    return pendingLoad;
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
      set((s) => ({ members: s.members.map((member) => member.id === id ? {...member,...toMember({...row,matricule:row.matricule??member.matricule,fonctions_metier:row.fonctions_metier??member.fonctionsMetier})} : member) }));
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
