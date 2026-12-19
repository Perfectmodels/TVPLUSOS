"use client";

import { useCallback, useEffect, useState } from "react";
import css from "./action-desk.module.css";
import { PageHeader } from "@/components/page-header";
import { ControlRecordGroup } from "@/components/admin-control-center";
import { CONTROL_FILTERS, isStoredControlFilters, type ControlGroup } from "@/lib/admin-control";
import { authenticatedRequest } from "@/lib/api-client";
import { workDay } from "@/lib/newsroom";
import { useTeamStore } from "@/lib/store";

type Filters = { filter: string; group: string; date: string; q: string; sort: string };
type SavedView = { id: string; name: string; filters: Filters };
const field = "rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700";
const button = "rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-navy disabled:opacity-50";

export function AdminRecords({ mode = "records", initialFilter, initialGroup, initialDate, initialQuery }: {
  mode?: "records" | "actions" | "search"; initialFilter?: string; initialGroup?: string; initialDate?: string; initialQuery?: string;
}) {
  const userId = useTeamStore((state) => state.userId);
  const [filters, setFilters] = useState<Filters>({ filter: initialFilter ?? "all", group: initialGroup ?? "", date: initialDate ?? workDay(), q: initialQuery ?? "", sort: "date" });
  const [draftQuery, setDraftQuery] = useState(initialQuery ?? "");
  const [savedViews, setSavedViews] = useState<SavedView[]>([]);
  const [ready, setReady] = useState(false);
  const [groups, setGroups] = useState<ControlGroup[]>([]);
  const [page, setPage] = useState(1); const [loading, setLoading] = useState(true);
  const [error, setError] = useState(""); const [notice, setNotice] = useState("");
  const storageKey = `tvplus:admin-views:${userId ?? "anonymous"}:${mode}`;
  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(storageKey) ?? "null");
      if (stored && Array.isArray(stored.views)) setSavedViews(stored.views.filter((entry: unknown) => !!entry && typeof entry === "object" && "id" in entry && typeof entry.id === "string" && "name" in entry && typeof entry.name === "string" && "filters" in entry && isStoredControlFilters(entry.filters)).slice(0, 6));
      if (!initialFilter && !initialGroup && !initialDate && initialQuery === undefined && isStoredControlFilters(stored?.last)) {
        setFilters(stored.last); setDraftQuery(stored.last.q ?? "");
      }
    } catch { /* Local persistence is optional. */ }
    setReady(true);
  }, [storageKey, initialFilter, initialGroup, initialDate, initialQuery]);
  useEffect(() => {
    if (!ready) return;
    try { localStorage.setItem(storageKey, JSON.stringify({ views: savedViews, last: filters })); } catch { /* Read and server operations remain available. */ }
  }, [filters, savedViews, storageKey, ready]);
  const [refresh,refreshNow]=useState(0);
  const [stamp,setStamp]=useState("");
  const load = useCallback(async (signal?: AbortSignal) => {
    if (!ready) return;
    setLoading(true); setError("");
    const params = new URLSearchParams({ view: mode === "search" ? "search" : "records", page: String(page), date: filters.date, sort: filters.sort });
    if (mode!=="actions" && filters.filter !== "all") params.set("filter", filters.filter);
    if (mode!=="actions" && filters.group) params.set("group", filters.group);
    if (mode === "actions") params.set("actionsOnly", "true");
    if (mode === "search" || mode==="actions") params.set("q", filters.q);
    try {
      const result = await authenticatedRequest(`/api/admin/control?${params}`, { signal }) as { groups: ControlGroup[] };
      if (!Array.isArray(result.groups)) throw new Error("La liste de dossiers est invalide.");
      if (!signal?.aborted) {setGroups(result.groups);setStamp(new Date().toLocaleTimeString("fr-FR",{timeZone:"Africa/Libreville",hour:"2-digit",minute:"2-digit"}));}
    } catch (cause) { if (!signal?.aborted) { setGroups([]); setError(cause instanceof Error ? cause.message : "Dossiers indisponibles."); } }
    finally { if (!signal?.aborted) setLoading(false); }
  }, [mode, page, filters, ready]);
  useEffect(() => { const controller = new AbortController(); void load(controller.signal); return () => controller.abort(); }, [load,refresh]);
  const updateFilters = (patch: Partial<Filters>) => { setPage(1); setNotice(""); setFilters((current) => ({ ...current, ...patch })); };
  const saveView = () => {
    const name = `${CONTROL_FILTERS.find((entry) => entry.value === filters.filter)?.label ?? (filters.group || "Tous les dossiers")} · ${filters.date}`;
    const next = [{ id: String(Date.now()), name, filters: { ...filters } }, ...savedViews].slice(0, 6);
    try { localStorage.setItem(storageKey, JSON.stringify({ views: next, last: filters })); setSavedViews(next); setNotice("Vue enregistrée sur cet appareil pour votre compte."); }
    catch { setError("Le stockage de cet appareil est indisponible. La vue n’a pas pu être enregistrée."); }
  };
  const hasNext = groups.some((group) => (group.total ?? 0) > page * 20);
  const total = groups.reduce((count, group) => count + (group.total ?? 0), 0);
  if(mode==="actions"){
    const tabs=[["all","Tout"],["incidents","Incidents"],["retards","Retards"],["validations","Validations"],["collaborateurs","Accès"]];
    const scope=tabs.some(([key])=>key===filters.filter)?filters.filter:"all";
    const byScope=(key:string)=>groups.filter(g=>key==="all"||g.filter===key);
    const sources=byScope(scope);
    const selected=sources.filter(g=>!filters.group||filters.group===g.key);
    const count=(list:ControlGroup[])=>loading?"…":error||!list.length||list.some(g=>g.total===null)?"—":list.reduce((n,g)=>n+(g.total??0),0);
    const entries=selected.flatMap(g=>g.items.map(item=>({...item,source:g})));
    entries.sort((a,b)=>filters.sort==="title"?a.title.localeCompare(b.title,"fr"):
      tabs.findIndex(t=>t[0]===a.source.filter)-tabs.findIndex(t=>t[0]===b.source.filter)||
      (a.source.filter==="retards"?1:-1)*((a.date||"").localeCompare(b.date||"")));
    const next=selected.some(g=>(g.total??0)>page*20);
    const failed=selected.filter(g=>g.total===null);
    const reset=()=>{setDraftQuery("");updateFilters({group:"",q:"",sort:"date",filter:"all"})};
    return <div className={css.desk}>
      <header><div><small>Administration</small><h1>Centre d’actions</h1></div>
      <div>{stamp&&!loading&&!error&&<small>Mis à jour à {stamp}</small>}<button disabled={loading} onClick={()=>refreshNow(n=>n+1)}>Actualiser</button></div></header>
      <nav aria-label="Actions à traiter">{tabs.map(([key,label])=><button key={key} aria-pressed={scope===key} onClick={()=>updateFilters({filter:key,group:""})}>{label} <b>{count(byScope(key))}</b></button>)}</nav>
      <div className={css.layout}>
      <section className={css.queue} aria-busy={loading}>
        <h2>{scope==="validations"?"Validations éditoriales":scope==="all"?"À traiter en priorité":scope==="collaborateurs"?"Demandes d’accès":scope==="retards"?"Échéances dépassées":"Incidents actifs"}</h2>
        <form onSubmit={e=>{e.preventDefault();updateFilters({q:draftQuery.trim()})}}>
          <input type="search" aria-label="Rechercher par titre ou nom" placeholder="Titre ou nom…" maxLength={100} value={draftQuery} onChange={e=>{setDraftQuery(e.target.value);if(!e.target.value&&filters.q)updateFilters({q:""})}}/>
          <button className={css.primary}>Rechercher</button>
          <select aria-label="Ordre des dossiers" value={filters.sort} onChange={e=>updateFilters({sort:e.target.value})}><option value="date">Priorité et date</option><option value="title">Titre A – Z</option></select>
        </form>
        {filters.q&&<button onClick={()=>{setDraftQuery("");updateFilters({q:""})}}>Effacer « {filters.q} » ×</button>}
        {error?<p role="alert">{error}</p>:loading?<p role="status">Actualisation en cours…</p>:<>
          {failed.map(g=><p key={g.key} role="alert">{g.label} — source indisponible</p>)}
          {!entries.length&&!failed.length&&<div className={css.empty} role="status"><strong>{page>1?"Fin de la liste":filters.q?"Aucun résultat":scope==="validations"?"Aucune validation en attente":"Aucune action en attente"}</strong>
          <p>{filters.q?"Modifiez votre recherche ou effacez le filtre.":selected.map(g=>g.label).join(" · ")}</p>
          {(scope!=="all"||filters.q||filters.group)&&<button onClick={reset}>Voir toutes les actions</button>}</div>}
          {entries.map(r=><article key={r.source.key+r.id} data-type={r.source.filter}>
          <div><small>{r.source.label} · {r.status.replaceAll("_"," ")}</small><h3>{r.title}</h3>
          {r.date&&<time dateTime={r.date}>{r.source.filter==="retards"?"Échéance du ":""}{new Date(r.date).toLocaleString("fr-FR",{dateStyle:"medium",timeStyle:"short",timeZone:"Africa/Libreville"})}</time>}</div>
          <a href={r.href} aria-label={"Ouvrir le module pour "+r.title}>Ouvrir le module →</a></article>)}
          {(next||page>1)&&<footer><button disabled={page===1} onClick={()=>setPage(page-1)}>Précédent</button>Page {page} · 20 par source<button disabled={!next} onClick={()=>setPage(page+1)}>Suivant</button></footer>}
        </>}
      </section>
      <aside><h2>Sources</h2>
        <button aria-pressed={!filters.group} onClick={()=>updateFilters({group:""})}>Toutes les sources <b>{count(sources)}</b></button>
        {sources.map(g=><button key={g.key} aria-pressed={filters.group===g.key} onClick={()=>updateFilters({group:g.key})}>{g.label} <b>{count([g])}</b></button>)}
        <details><summary>Mes vues</summary>
        {savedViews.map(v=><button key={v.id} onClick={()=>{updateFilters(v.filters);setDraftQuery(v.filters.q)}}>{v.name} {v.filters.q}</button>)}
        <button onClick={saveView}>Enregistrer cette vue</button>
        {notice&&<p role="status">{notice}</p>}</details>
        <button onClick={reset}>Réinitialiser les filtres</button>
      </aside></div>
    </div>
  }
  return <>
    <PageHeader eyebrow="TV+A OS / Administration générale" title={mode === "search" ? "Recherche globale" : "Dossiers opérationnels"} description={"Consultez les listes filtrées, puis ouvrez l’outil métier pour intervenir."} actions={<button className={button} onClick={() => void load()} disabled={loading}>Actualiser</button>} />
    <div className="space-y-5 p-5 lg:p-8">
      <section className="rounded-xl border border-slate-200 bg-white p-4"><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <label className="space-y-1 text-xs font-semibold text-slate-600">Périmètre<select className={`${field} w-full`} value={filters.filter} onChange={(event) => updateFilters({ filter: event.target.value, group: "" })}><option value="all">Tous les dossiers</option>{CONTROL_FILTERS.map((entry) => <option key={entry.value} value={entry.value}>{entry.label}</option>)}</select></label>
        <label className="space-y-1 text-xs font-semibold text-slate-600">Journée de programmation<input className={`${field} w-full`} type="date" value={filters.date} onChange={(event) => { if (event.target.value) updateFilters({ date: event.target.value }); }} /></label>
        <label className="space-y-1 text-xs font-semibold text-slate-600">Trier les listes<select value={filters.sort} className={`${field} w-full`} onChange={(event) => updateFilters({ sort: event.target.value })}><option value="date">Date / échéance</option><option value="title">Titre de A à Z</option></select></label>
        <label className="space-y-1 text-xs font-semibold text-slate-600">Vues enregistrées sur cet appareil<select value="" className={`${field} w-full`} onChange={(event) => { const view = savedViews.find((entry) => entry.id === event.target.value); if (view) { updateFilters(view.filters); setDraftQuery(view.filters.q); } }}><option value="">Charger une vue…</option>{savedViews.map((view) => <option key={view.id} value={view.id}>{view.name}</option>)}</select></label>
      </div>
      <div className="mt-3 flex flex-wrap gap-2"><button className={button} onClick={saveView}>Enregistrer cette vue</button><button className={button} onClick={() => { updateFilters({ filter: "all", group: "", q: "", sort: "date", date: workDay() }); setDraftQuery(""); }}>Réinitialiser les filtres</button></div>
      {mode === "search" && <form className="mt-4 flex gap-2" onSubmit={(event) => { event.preventDefault(); updateFilters({ q: draftQuery.trim() }); }}><label className="sr-only" htmlFor="admin-search-query">Rechercher</label><input id="admin-search-query" className={`${field} min-w-0 flex-1`} maxLength={100} value={draftQuery} onChange={(event) => setDraftQuery(event.target.value)} placeholder="Nom, émission, sujet ou titre d’article…" /><button className={button}>Chercher</button></form>}
      </section>
      {notice && <p role="status" className="rounded-xl bg-blue-50 p-4 text-sm text-blue-800">{notice}</p>}
      {error && <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-800">{error} <button className="font-bold underline" onClick={() => void load()}>Réessayer</button></p>}
      <p role="status" className="text-sm text-slate-500">{loading ? "Chargement des dossiers…" : `${total} dossier(s) dans les sources affichées · page ${page}`}</p>
      {!loading && mode === "search" && !filters.q && <p className="rounded-xl bg-white p-5 text-sm text-slate-600">Saisissez un nom ou un titre pour rechercher dans les données autorisées.</p>}
      {groups.map((group) => <ControlRecordGroup key={group.key} group={group} loading={loading} />)}
      {!loading && !error && !groups.length && (mode !== "search" || filters.q) && <p className="rounded-xl bg-white p-5 text-sm text-slate-600">Aucun dossier ne correspond à ce périmètre.</p>}
      <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-xs text-slate-500">20 résultats par source et par page. Les actions sensibles restent dans leur module métier.</p><div className="flex gap-2"><button className={button} disabled={page === 1 || loading} onClick={() => setPage((current) => current - 1)}>Précédent</button><button className={button} disabled={!hasNext || loading} onClick={() => setPage((current) => current + 1)}>Suivant</button></div></div>
    </div>
  </>;
}
