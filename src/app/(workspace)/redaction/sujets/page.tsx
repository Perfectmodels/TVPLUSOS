import { createSubject, transitionSubject, assignSubject, addSubjectComment } from "@/app/actions";
import { createClient } from "@/lib/supabase/server";

const labels: Record<string, string> = {
  propose: "Proposé", en_examen: "En examen", valide: "Validé", affecte: "Affecté", terrain: "Terrain",
  derushage: "Dérushage", montage: "Montage", controle_editorial: "Contrôle éditorial", pret_a_diffuser: "Prêt à diffuser",
  diffuse: "Diffusé", archive: "Archivé", rejete: "Rejeté", suspendu: "Suspendu", a_corriger: "À corriger", annule: "Annulé",
};
const categories = ["politique", "economie", "societe", "sante", "education", "culture", "sport", "justice", "environnement", "technologie", "international", "autres"];
const transitions: Record<string, string[]> = {
  propose: ["en_examen", "rejete", "suspendu"], en_examen: ["valide", "propose", "rejete", "suspendu"],
  valide: ["affecte", "suspendu"], affecte: ["terrain", "suspendu"], terrain: ["derushage", "a_corriger", "suspendu"],
  derushage: ["montage", "a_corriger", "suspendu"], montage: ["controle_editorial", "a_corriger", "suspendu"],
  controle_editorial: ["pret_a_diffuser", "a_corriger", "montage", "suspendu"], a_corriger: ["terrain", "derushage", "montage", "controle_editorial", "suspendu"],
  pret_a_diffuser: ["diffuse", "annule"], diffuse: ["archive"], suspendu: ["en_examen", "affecte", "annule"],
};
const transitionPermission: Record<string, string> = {
  en_examen: "subjects.review", rejete: "subjects.review", suspendu: "subjects.review", propose: "subjects.review",
  affecte: "subjects.assign", valide: "subjects.validate", controle_editorial: "subjects.validate", pret_a_diffuser: "subjects.validate",
  diffuse: "subjects.validate", archive: "subjects.validate", annule: "subjects.validate", a_corriger: "subjects.validate",
  terrain: "subjects.work", derushage: "subjects.work", montage: "subjects.work",
};
const fmt = (value?: string | null) => value ? new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value)) : "Non définie";

export default async function SubjectsPage({ searchParams }: { searchParams: Record<string, string | string[] | undefined> }) {
  const supabase = await createClient();
  if (!supabase) return null;
  const [{ data: permissions }, { data: subjects }, { data: profiles }] = await Promise.all([
    supabase.rpc("my_permissions"),
    supabase.from("subjects").select("id,title,description,angle,category,priority,workflow_state,assigned_to,due_at,created_at,created_by").order("created_at", { ascending: false }).limit(100),
    supabase.from("profiles").select("id,full_name,status").eq("status", "active").order("full_name"),
  ]);
  const access = new Set((permissions || []) as string[]);
  const canCreate = access.has("subjects.create");
  const canAssign = access.has("subjects.assign");
  const canComment = access.has("comments.create");
  const items = subjects || [];
  const ids = items.map((item) => item.id);
  const [{ data: events }, { data: comments }] = ids.length ? await Promise.all([
    supabase.from("subject_events").select("subject_id,actor_id,from_state,to_state,reason,created_at").in("subject_id", ids).order("created_at", { ascending: false }).limit(250),
    access.has("comments.read") ? supabase.from("subject_comments").select("subject_id,author_id,body,created_at").in("subject_id", ids).order("created_at", { ascending: false }).limit(250) : Promise.resolve({ data: [] }),
  ]) : [{ data: [] }, { data: [] }];
  const p = searchParams || {};
  const message = typeof p.created === "string" ? "Sujet enregistré." : typeof p.updated === "string" ? "Workflow mis à jour." : typeof p.assigned === "string" ? "Affectation enregistrée." : typeof p.commented === "string" ? "Commentaire ajouté." : "";
  const error = typeof p.error === "string" ? p.error : "";

  return <main className="content">
    <p className="eyebrow">Rédaction · Cycle éditorial</p><h1>Sujets</h1>
    <p className="subhead">Propositions, responsabilités, échéances et historique des transitions.</p>
    <div className="summary-row"><span>{items.length} sujet{items.length === 1 ? "" : "s"} visible{items.length === 1 ? "" : "s"}</span><span className="status"><span className="status-dot" style={{ background: "#2d9b6e" }} />Données filtrées par vos accès</span></div>
    {message && <div className="feedback success" role="status">{message}</div>}
    {error && <div className="feedback error" role="alert">{error === "save" ? "Le sujet n’a pas été enregistré. Vérifiez les champs et vos droits." : error === "assignment" ? "L’affectation a échoué. Vérifiez la fonction et le périmètre du membre." : "Cette action n’est pas autorisée ou la transition métier n’est pas valide."}</div>}

    {canCreate && <details className="panel create-panel"><summary>Proposer un sujet</summary><form action={createSubject} className="form-grid">
      <label>Titre<input name="title" required minLength={5} maxLength={240} placeholder="Sujet à traiter" /></label>
      <label>Rubrique<select name="category">{categories.map((category) => <option key={category} value={category}>{category}</option>)}</select></label>
      <label className="wide">Description<textarea name="description" rows={3} maxLength={8000} placeholder="Contexte et informations à traiter" /></label>
      <label className="wide">Angle éditorial<textarea name="angle" rows={2} maxLength={2000} placeholder="Question ou point de vue à examiner" /></label>
      <label>Priorité<select name="priority"><option value="normale">Normale</option><option value="haute">Haute</option><option value="urgente">Urgente</option><option value="basse">Basse</option></select></label>
      <label>Échéance<input type="datetime-local" name="due_at" /></label>
      <div className="wide"><button className="primary" type="submit">Enregistrer la proposition</button></div>
    </form></details>}

    <section className="subject-list" aria-label="Liste des sujets">
      {items.length === 0 ? <div className="empty-state">Aucun sujet n’est encore accessible dans votre périmètre.</div> : items.map((subject) => {
        const history = (events || []).filter((event) => event.subject_id === subject.id).slice(0, 4);
        const thread = (comments || []).filter((comment) => comment.subject_id === subject.id).slice(0, 3);
        const allowedTransitions = (transitions[subject.workflow_state] || []).filter((state) => access.has(transitionPermission[state]));
        return <article key={subject.id} className="panel subject-card">
          <div className="subject-top"><div><span className={`badge priority-${subject.priority}`}>{subject.priority}</span><span className="category-label">{subject.category}</span></div><span className="badge state">{labels[subject.workflow_state] || subject.workflow_state}</span></div>
          <h2>{subject.title}</h2>
          {subject.description && <p className="body-copy">{subject.description}</p>}
          {subject.angle && <p className="angle"><strong>Angle :</strong> {subject.angle}</p>}
          <div className="subject-meta"><span>Créé {fmt(subject.created_at)}</span><span>Échéance {fmt(subject.due_at)}</span><span>Priorité {subject.priority}</span></div>

          {allowedTransitions.length > 0 && <form action={transitionSubject} className="inline-form">
            <input type="hidden" name="subject_id" value={subject.id} />
            <select name="next_state" aria-label="Nouvel état du sujet">{allowedTransitions.map((state) => <option key={state} value={state}>{labels[state]}</option>)}</select>
            <input name="reason" aria-label="Motif ou note" placeholder="Motif (obligatoire pour une correction)" maxLength={1200} />
            <button className="secondary" type="submit">Appliquer</button>
          </form>}

          {canAssign && <form action={assignSubject} className="inline-form">
            <input type="hidden" name="subject_id" value={subject.id} />
            <select name="profile_id" required aria-label="Collaborateur à affecter"><option value="">Affecter à…</option>{(profiles || []).map((profile) => <option key={profile.id} value={profile.id}>{profile.full_name || profile.id.slice(0, 8)}</option>)}</select>
            <select name="assignment_role" aria-label="Rôle de production"><option value="responsable">Responsable</option><option value="journaliste">Journaliste</option><option value="realisateur">Réalisateur</option><option value="monteur">Monteur</option><option value="digital">Digital</option><option value="contributeur">Contributeur</option></select>
            <button className="secondary" type="submit">Affecter</button>
          </form>}

          {history.length > 0 && <details className="history"><summary>Historique ({history.length})</summary><ol>{history.map((event) => <li key={`${event.subject_id}-${event.created_at}`}><strong>{labels[event.to_state] || event.to_state}</strong><span>{event.reason || "Transition enregistrée"} · {fmt(event.created_at)}</span></li>)}</ol></details>}
          {thread.map((comment) => <div key={`${comment.author_id}-${comment.created_at}`} className="comment"><span>{comment.body}</span><small>{comment.author_id.slice(0, 8)} · {fmt(comment.created_at)}</small></div>)}
          {canComment && <form action={addSubjectComment} className="inline-form comment-form"><input type="hidden" name="subject_id" value={subject.id} /><input name="body" required maxLength={5000} placeholder="Ajouter un commentaire interne" /><button className="secondary" type="submit">Commenter</button></form>}
        </article>;
      })}
    </section>
  </main>;
}
