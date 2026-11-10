import { createNewsItem, verifyNewsItem } from "@/app/actions";
import { createClient } from "@/lib/supabase/server";

const categories = ["politique", "economie", "societe", "sante", "education", "culture", "sport", "justice", "environnement", "technologie", "international", "autres"];
const verification: Record<string, string> = { pending: "À vérifier", verified: "Vérifiée", disputed: "Contestée", false: "Information fausse", unverified: "Non vérifiée" };
const fmt = (value?: string | null) => value ? new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value)) : "Date non fournie";

export default async function WatchPage({ searchParams }: { searchParams: Record<string, string | string[] | undefined> }) {
  const supabase = await createClient();
  if (!supabase) return null;
  const [{ data: permissions }, { data: items }] = await Promise.all([
    supabase.rpc("my_permissions"),
    supabase.from("news_items").select("id,title,summary,url,category,published_at,verification_status,collected_at").order("collected_at", { ascending: false }).limit(100),
  ]);
  const access = new Set((permissions || []) as string[]);
  const canAdd = access.has("news.manage");
  const canVerify = access.has("news.verify");
  const p = searchParams || {};
  const message = typeof p.created === "string" ? "Élément de veille enregistré avec le statut À vérifier." : typeof p.verified === "string" ? "Statut de vérification enregistré." : "";
  const error = typeof p.error === "string" ? "L’opération a échoué. Vérifiez vos droits, les champs et la source." : "";
  return <main className="content">
    <p className="eyebrow">Rédaction · Veille éditoriale</p><h1>Veille</h1>
    <p className="subhead">Chaque élément conserve sa source et son statut de vérification. Un contenu collecté n’est pas réputé vérifié.</p>
    {message && <div className="feedback success" role="status">{message}</div>}{error && <div className="feedback error" role="alert">{error}</div>}
    {canAdd && <details className="panel create-panel"><summary>Enregistrer un élément de veille</summary><form action={createNewsItem} className="form-grid">
      <label>Titre<input name="title" required minLength={5} maxLength={240} /></label>
      <label>Rubrique<select name="category">{categories.map((category) => <option key={category} value={category}>{category}</option>)}</select></label>
      <label className="wide">Résumé<textarea name="summary" rows={3} maxLength={5000} /></label>
      <label className="wide">Lien source<input name="url" type="url" placeholder="https://…" /></label>
      <div className="wide"><button className="primary" type="submit">Enregistrer comme à vérifier</button></div>
    </form></details>}
    <div className="summary-row"><span>{items?.length || 0} élément{(items?.length || 0) === 1 ? "" : "s"} visible{(items?.length || 0) === 1 ? "" : "s"}</span><span>Les intégrations RSS/API ne sont pas encore connectées.</span></div>
    <section className="subject-list" aria-label="Éléments de veille">
      {!items?.length ? <div className="empty-state">Aucun élément de veille n’est enregistré pour le moment.</div> : items.map((item) => <article key={item.id} className="panel subject-card">
        <div className="subject-top"><span className="category-label">{item.category}</span><span className={`badge verify-${item.verification_status}`}>{verification[item.verification_status] || item.verification_status}</span></div>
        <h2>{item.title}</h2>{item.summary && <p className="body-copy">{item.summary}</p>}
        <div className="subject-meta"><span>Publié : {fmt(item.published_at)}</span><span>Repéré : {fmt(item.collected_at)}</span>{item.url && <a href={item.url} target="_blank" rel="noreferrer">Ouvrir la source ↗</a>}</div>
        {canVerify && <form action={verifyNewsItem} className="inline-form"><input type="hidden" name="news_id" value={item.id} /><select name="verification_status" defaultValue={item.verification_status === "pending" ? "verified" : item.verification_status}><option value="verified">Vérifiée</option><option value="disputed">Contestée</option><option value="false">Fausse</option><option value="unverified">Non vérifiée</option></select><button className="secondary" type="submit">Enregistrer la vérification</button></form>}
      </article>)}
    </section>
  </main>;
}
