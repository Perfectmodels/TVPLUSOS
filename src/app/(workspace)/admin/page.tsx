import { grantMemberRole, revokeMemberRole, setMemberStatus } from "@/app/actions";
import { createClient } from "@/lib/supabase/server";

const roleLabels: Record<string, string> = {
  superadmin: "Superadministrateur", admin: "Administrateur", direction: "Direction générale",
  redacteur_en_chef: "Rédacteur en chef", chef_edition: "Chef d’édition", journaliste: "Journaliste",
  correspondant: "Correspondant", presentateur: "Présentateur", realisateur: "Réalisateur", monteur: "Monteur",
  community_manager: "Community Manager", documentaliste: "Documentaliste", responsable_administratif: "Responsable administratif",
};
const fmt = (value?: string | null) => value ? new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium" }).format(new Date(value)) : "Permanent";

export default async function AdminPage({ searchParams }: { searchParams: Record<string, string | string[] | undefined> }) {
  const supabase = await createClient();
  if (!supabase) return null;
  const [{ data: permissions }, { data: profiles }, { data: roleAssignments }] = await Promise.all([
    supabase.rpc("my_permissions"),
    supabase.from("profiles").select("id,email,full_name,status,created_at").order("created_at", { ascending: false }).limit(200),
    supabase.from("profile_roles").select("profile_id,role_key,expires_at,granted_at").order("granted_at", { ascending: false }),
  ]);
  const access = new Set((permissions || []) as string[]);
  if (!access.has("members.manage")) return <main className="content"><p className="eyebrow">Administration</p><h1>Accès restreint</h1><p className="subhead">Votre compte ne dispose pas de la permission de gérer les membres.</p></main>;
  const p = searchParams || {};
  const message = p.updated ? "Statut du compte enregistré." : p.roleGranted ? "Fonction attribuée." : p.roleRevoked ? "Fonction révoquée." : "";
  const error = p.error ? "Action refusée ou impossible. Vérifiez vos droits et les fonctions déjà attribuées." : "";
  const roles = ["direction", "redacteur_en_chef", "chef_edition", "journaliste", "correspondant", "presentateur", "realisateur", "monteur", "community_manager", "documentaliste", "responsable_administratif"];
  if (access.has("members.grant_admin")) roles.unshift("admin");
  if (access.has("members.grant_superadmin")) roles.unshift("superadmin");

  return <main className="content">
    <p className="eyebrow">Administration · Comptes et accès</p><h1>Équipe TV+ Afrique</h1>
    <p className="subhead">Activez les comptes et attribuez plusieurs fonctions avec une échéance facultative.</p>
    {message && <div className="feedback success" role="status">{message}</div>}{error && <div className="feedback error" role="alert">{error}</div>}
    <div className="summary-row"><span>{profiles?.length || 0} compte{(profiles?.length || 0) === 1 ? "" : "s"}</span><span>Les fonctions privilégiées suivent des règles distinctes.</span></div>
    <section className="subject-list" aria-label="Membres">
      {!profiles?.length ? <div className="empty-state">Aucun profil n’est encore enregistré.</div> : profiles.map((profile) => {
        const assigned = (roleAssignments || []).filter((assignment) => assignment.profile_id === profile.id);
        return <article className="panel subject-card" key={profile.id}>
          <div className="subject-top"><div><span className={`badge ${profile.status === "active" ? "verify-verified" : "priority-haute"}`}>{profile.status === "active" ? "Actif" : profile.status === "suspended" ? "Suspendu" : "En attente"}</span></div><span className="category-label">{profile.id.slice(0, 8)}</span></div>
          <h2>{profile.full_name || "Nom non renseigné"}</h2><p className="small-muted">{profile.email}</p>
          <div className="role-list">{assigned.length ? assigned.map((assignment) => <span className="role-chip" key={`${assignment.profile_id}-${assignment.role_key}`}>{roleLabels[assignment.role_key] || assignment.role_key}<small>{fmt(assignment.expires_at)}</small>
            <form action={revokeMemberRole}><input type="hidden" name="profile_id" value={profile.id} /><input type="hidden" name="role_key" value={assignment.role_key} /><button className="text-button" type="submit">Révoquer</button></form>
          </span>) : <span className="small-muted">Aucune fonction attribuée</span>}</div>
          <form action={setMemberStatus} className="inline-form"><input type="hidden" name="profile_id" value={profile.id} /><select name="status" defaultValue={profile.status}><option value="pending">En attente</option><option value="active">Actif</option><option value="suspended">Suspendu</option></select><button className="secondary" type="submit">Enregistrer le statut</button></form>
          <form action={grantMemberRole} className="inline-form"><input type="hidden" name="profile_id" value={profile.id} /><select name="role_key" required defaultValue=""><option value="" disabled>Attribuer une fonction…</option>{roles.map((role) => <option key={role} value={role}>{roleLabels[role]}</option>)}</select><label className="expiry-field">Expire le <input type="datetime-local" name="expires_at" /></label><button className="secondary" type="submit">Attribuer</button></form>
        </article>;
      })}
    </section>
  </main>;
}
