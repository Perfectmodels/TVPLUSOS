import Link from "next/link";
import { createClient } from "@/lib/supabase/server";

export default async function HomePage() {
  const supabase = await createClient();
  if (!supabase) return null;
  const [{ data: profile }, { data: permissions }] = await Promise.all([
    supabase.from("profiles").select("full_name,status").maybeSingle(),
    supabase.rpc("my_permissions"),
  ]);
  const access = new Set((permissions || []) as string[]);
  const canReadSubjects = access.has("subjects.read") || access.has("subjects.create");
  const canReadNews = access.has("news.read");
  const [subjectCount, openNewsCount] = await Promise.all([
    canReadSubjects ? supabase.from("subjects").select("id", { count: "exact", head: true }).neq("workflow_state", "archive") : Promise.resolve({ count: null }),
    canReadNews ? supabase.from("news_items").select("id", { count: "exact", head: true }).eq("verification_status", "pending") : Promise.resolve({ count: null }),
  ]);
  return <main className="content">
    <p className="eyebrow">Centre de commandement</p>
    <h1>Bonjour{profile?.full_name ? `, ${profile.full_name.split(" ")[0]}` : ""}</h1>
    <p className="subhead">Suivez les éléments éditoriaux auxquels votre fonction vous donne accès.</p>
    {profile?.status !== "active" ? <div className="notice">Votre compte est authentifié mais attend son activation et l’attribution de fonctions. Les données opérationnelles restent masquées jusqu’à cette étape.</div> : <>
      <section className="grid" aria-label="Indicateurs enregistrés">
        {canReadSubjects && <article className="panel"><div className="metric-label">Sujets actifs</div><div className="metric-value">{subjectCount.count ?? 0}</div><Link className="panel-link" href="/redaction/sujets">Ouvrir les sujets</Link></article>}
        {canReadNews && <article className="panel"><div className="metric-label">Veille à vérifier</div><div className="metric-value">{openNewsCount.count ?? 0}</div><Link className="panel-link" href="/veille">Ouvrir la veille</Link></article>}
        {!canReadSubjects && !canReadNews && <article className="panel"><div className="metric-label">Espaces autorisés</div><div className="metric-value">Aucun module éditorial</div><p className="small-muted">Les rôles attribués détermineront les données affichées.</p></article>}
      </section>
      <div className="notice">Les compteurs proviennent de la base TV+A OS. Les statistiques non encore alimentées par une intégration n’apparaissent pas ici.</div>
    </>}
  </main>;
}
