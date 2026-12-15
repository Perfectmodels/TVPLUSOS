"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { PageHeader } from "@/components/page-header";
import { authenticatedRequest } from "@/lib/api-client";

type Collection={last_finished_at:string|null;last_result:{success?:boolean;found?:number;inserted?:number;sources?:{name:string;count:number;ok:boolean}[]}};
type Watch = {
  id: string;
  title: string;
  summary: string;
  source_url: string;
  source_label?:string;
  published_at?:string|null;
  country: string;
  urgency: string;
  status: string;
  detected_at: string;
  verifications?: {id:string;method:string;outcome:string;notes:string;evidence_url:string}[];
};
type EditorialEvent={id:string;title:string;status:string;watchItemIds:string[]};
type Overview = { watchItems: Watch[]; events?:EditorialEvent[] };

const pending = (status: string) => status === "nouveau" || status === "a_examiner";
const formatDate = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" }).format(date);
};

export function EditorialWorkspace() {
  const [collecting,setCollecting]=useState(false),[canCollect,setCanCollect]=useState(false),[collection,setCollection]=useState<Collection|null>(null);
  const [items, setItems] = useState<Watch[]>([]);
  const [events,setEvents]=useState<EditorialEvent[]>([]);
  const [review,setReview]=useState<string|null>(null);
  const [method,setMethod]=useState(""),[outcome,setOutcome]=useState("partielle"),[notes,setNotes]=useState(""),[evidence,setEvidence]=useState("");
  const [busy,setBusy]=useState(false);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("en_attente");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastRefresh, setLastRefresh] = useState<Date | null>(null);

  const load = useCallback(async (initial = false) => {
    if (initial) setLoading(true);
    try {
      const response = await authenticatedRequest("/api/editorial/overview") as Overview;
      if (!response || !Array.isArray(response.watchItems)) throw new Error("Les actualités sont indisponibles.");
      setItems(response.watchItems);
      setEvents(response.events??[]);
      try{const s=await authenticatedRequest("/api/cron/editorial-watch") as {state:Collection|null;canCollect:boolean};setCollection(s.state);setCanCollect(s.canCollect);}catch{setCollection(null);setCanCollect(false);}
      setLastRefresh(new Date());
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Impossible d'afficher la veille.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(true);
    // Refresh the inbox view only. Collection and insertion happen exclusively in the scheduled server job.
    const timer = window.setInterval(() => void load(), 60_000);
    return () => window.clearInterval(timer);
  }, [load]);

  async function collect(){
    setCollecting(true);setError(null);
    try{await authenticatedRequest("/api/cron/editorial-watch",{method:"POST",timeoutMs:40000});await load(true)}
    catch(e){setError(e instanceof Error?e.message:"Collecte impossible.")}
    finally{setCollecting(false)}
  }
  async function act(path:string,method:string,body:Record<string,unknown>){
    if(busy)return;setBusy(true);setError(null);
    try{await authenticatedRequest(path,{method,body:JSON.stringify(body)});await load();}
    catch(e){setError(e instanceof Error?e.message:"Action impossible.");}
    finally{setBusy(false);}
  }
  const awaiting = items.filter(item => pending(item.status)).length;
  const filtered = useMemo(() => {
    const needle = query.toLocaleLowerCase("fr").trim();
    return items.filter(item => (
      (filter === "tous" || (filter === "en_attente" ? pending(item.status) : item.status === filter)) &&
      (!needle || [item.title, item.summary, item.country].join(" ").toLocaleLowerCase("fr").includes(needle))
    ));
  }, [items, filter, query]);

  return (
    <>
      <PageHeader
        eyebrow="TV+A OS / Rédaction"
        title="Veille automatique"
        description="Les informations repérées par les sources configurées arrivent ici en attente de traitement. Cliquez sur une actualité pour ouvrir son brouillon."
        actions={<div className="flex flex-wrap gap-2"><button type="button" onClick={()=>void load(true)} className="aos-chip">Actualiser la liste</button>{canCollect&&<button type="button" disabled={collecting} onClick={()=>void collect()} className="aos-chip">{collecting?"Collecte…":"Collecter maintenant"}</button>}<Link href="/veille/flux" className="aos-chip">Flux & remix IA</Link></div>}
      />
      <div className="space-y-5 p-4 sm:p-8">
        <div className="grid gap-3 sm:grid-cols-3">
          <Stat label="En attente" value={awaiting} />
          <Stat label="Actualités repérées" value={items.length} />
          <Stat label="Autres statuts" value={items.length - awaiting} />
        </div>
        <div className="rounded-2xl border border-blue-100 bg-blue-50/70 px-4 py-3 text-sm leading-6 text-blue-950">
          <strong>Collecte serveur.</strong> Les nouvelles actualités sont dédoublonnées et placées en attente de vérification. Aucune publication automatique.
          {collection?.last_finished_at&&<p>Dernière collecte : {formatDate(collection.last_finished_at)} · {collection.last_result.found??0} détectées · {collection.last_result.inserted??0} nouvelles.</p>}
          {collection?.last_result.sources&&<details><summary>État des sources</summary>{collection.last_result.sources.map(s=><p key={s.name}>{s.name} : {s.ok?s.count+" sujets":"indisponible"}</p>)}</details>}
          {lastRefresh && <span className="ml-2 text-blue-700">Liste consultée à {formatDate(lastRefresh.toISOString())}.</span>}
        </div>
        {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</div>}
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-bold text-navy">Boîte de réception éditoriale</h2>
              <p className="text-sm text-slate-500">Toute l’actualité collectée, classée du plus récent au plus ancien.</p>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input aria-label="Rechercher dans les actualités" value={query} onChange={event => setQuery(event.target.value)} placeholder="Rechercher un sujet…" className="min-w-0 rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-blue-500 focus:outline-none" />
              <select aria-label="Filtrer les actualités" value={filter} onChange={event => setFilter(event.target.value)} className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm">
                <option value="en_attente">En attente</option>
                <option value="tous">Tous les sujets</option>
                <option value="en_verification">En vérification</option>
                <option value="retenu">Retenus</option>
                <option value="transforme">Transformés en événements</option>
                <option value="rejete">Rejetés</option>
              </select>
            </div>
          </div>
          {loading ? <p className="px-5 py-10 text-center text-sm text-slate-500">Chargement des actualités…</p> :
            filtered.length === 0 ? <p className="px-5 py-10 text-center text-sm text-slate-500">Aucune actualité dans cette sélection. Consultez l’état de la collecte.</p> :
            <ul className="divide-y divide-slate-100">
              {filtered.map(item => (
                <li key={item.id}>
                  <Link href={`/veille/${encodeURIComponent(item.id)}`} className="group flex flex-col gap-3 px-5 py-5 transition hover:bg-blue-50/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className={`rounded-full px-2.5 py-1 font-semibold ${pending(item.status) ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-600"}`}>{pending(item.status) ? "En attente" : item.status.replace(/_/g, " ")}</span>
                        {item.source_label&&<span>{item.source_label}</span>}{item.country && <span className="text-slate-500">{item.country}</span>}
                        {item.urgency === "urgente" && <span className="font-semibold text-red-700">Urgent</span>}
                        <time className="text-slate-400">{formatDate(item.published_at||item.detected_at)}</time>
                      </div>
                      <h3 className="text-base font-bold leading-snug text-navy group-hover:text-blue-800">{item.title}</h3>
                      {item.summary && <p className="line-clamp-2 text-sm leading-6 text-slate-600">{item.summary}</p>}
                    </div>
                    <span className="shrink-0 self-start rounded-lg bg-navy px-4 py-2 text-sm font-semibold text-white sm:self-center">Rédiger →</span>
                  </Link>
                  {canCollect&&<div className="px-5 pb-4">
                    <button type="button" className="aos-chip" onClick={()=>{setReview(review===item.id?null:item.id);setMethod("");setOutcome("partielle");setNotes("");setEvidence("");}}>Vérification et décision</button>
                    {review===item.id&&<div className="mt-3 space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
                      {item.source_url&&<a href={item.source_url} target="_blank" rel="noreferrer" className="text-blue-700 underline">Consulter la source originale</a>}
                      {(item.verifications??[]).map(v=><div key={v.id} className="rounded-lg bg-white p-3"><strong>{v.outcome.replace(/_/g," ")}</strong> · {v.method}<p>{v.notes}</p></div>)}
                      {!["transforme","rejete","archive","fusionne"].includes(item.status)&&<>
                        <label className="block">Méthode de vérification<input value={method} maxLength={100} onChange={e=>setMethod(e.target.value)} className="mt-1 w-full rounded-lg border p-2" placeholder="Recoupement, appel, document officiel…" /></label>
                        <label className="block">Conclusion<select value={outcome} onChange={e=>setOutcome(e.target.value)} className="mt-1 w-full rounded-lg border p-2"><option value="partielle">Partielle</option><option value="confirmee">Confirmée</option><option value="contradictoire">Contradictoire</option><option value="fausse">Fausse</option><option value="non_verifiable">Non vérifiable</option></select></label>
                        <label className="block">Éléments de preuve<textarea value={notes} onChange={e=>setNotes(e.target.value)} maxLength={4000} className="mt-1 w-full rounded-lg border p-2"/></label>
                        <label className="block">URL de preuve (facultative)<input value={evidence} maxLength={2048} onChange={e=>setEvidence(e.target.value)} className="mt-1 w-full rounded-lg border p-2"/></label>
                        <button className="aos-chip" disabled={busy||!method.trim()||(!notes.trim()&&!evidence.trim())} onClick={()=>void act("/api/editorial/watch/"+item.id+"/verifications","POST",{method,outcome,notes,evidenceUrl:evidence})}>Enregistrer la vérification</button>
                        <div className="flex flex-wrap gap-2">
                        {item.status!=="retenu"&&item.verifications?.[0]?.outcome==="confirmee"&&<button className="aos-chip" disabled={busy} onClick={()=>void act("/api/editorial/watch/"+item.id,"PATCH",{status:"retenu"})}>Retenir le sujet</button>}
                        <button className="aos-chip" disabled={busy} onClick={()=>void act("/api/editorial/watch/"+item.id,"PATCH",{status:"rejete"})}>Rejeter</button>
                        {item.status==="retenu"&&item.verifications?.[0]?.outcome==="confirmee"&&<button className="aos-chip" disabled={busy} onClick={()=>void act("/api/editorial/events","POST",{title:item.title.slice(0,200),description:item.summary.slice(0,4000),country:item.country,priority:"normale",watchItemIds:[item.id]})}>Créer un événement à valider</button>}
                        </div>
                      </>}
                      {events.filter(e=>e.watchItemIds.includes(item.id)).map(e=><div key={e.id} className="rounded-lg border bg-white p-3"><p>{e.title} · {e.status}</p>{e.status==="a_valider"&&<button className="aos-chip" disabled={busy} onClick={()=>void act("/api/editorial/events","PATCH",{eventId:e.id,status:"valide"})}>Valider l’événement</button>}</div>)}
                      <Link className="text-blue-700 underline" href="/redaction?tab=conferences">Conférences de rédaction</Link>
                    </div>}
                  </div>}
                </li>
              ))}
            </ul>
          }
        </section>
      </div>
    </>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p><strong className="mt-2 block text-3xl font-black tabular-nums text-navy">{value}</strong></div>;
}
