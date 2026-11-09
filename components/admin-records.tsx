"use client";

import { useCallback, useEffect, useState } from "react";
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
  const load = useCallback(async (signal?: AbortSignal) => {
    if (!ready) return;
    setLoading(true); setError("");
    const params = new URLSearchParams({ view: mode === "search" ? "search" : "records", page: String(page), date: filters.date, sort: filters.sort });
    if (filters.filter !== "all") params.set("filter", filters.filter);
    if (filters.group) params.set("group", filters.group);
    if (mode === "actions") params.set("actionsOnly", "true");
    if (mode === "search") params.set("q", filters.q);
    try {
      const result = await authenticatedRequest(`/api/admin/control?${params}`, { signal }) as { groups: ControlGroup[] };
      if (!Array.isArray(result.groups)) throw new Error("La liste de dossiers est invalide.");
      if (!signal?.aborted) setGroups(result.groups);
    } catch (cause) { if (!signal?.aborted) { setGroups([]); setError(cause instanceof Error ? cause.message : "Dossiers indisponibles."); } }
    finally { if (!signal?.aborted) setLoading(false); }
  }, [mode, page, filters, ready]);
  useEffect(() => { const controller = new AbortController(); void load(controller.signal); return () => controller.abort(); }, [load]);
  const updateFilters = (patch: Partial<Filters>) => { setPage(1); setNotice(""); setFilters((current) => ({ ...current, ...patch })); };
  const saveView = () => {
    const name = `${CONTROL_FILTERS.find((entry) => entry.value === filters.filter)?.label ?? (filters.group || "Tous les dossiers")} · ${filters.date}`;
    const next = [{ id: String(Date.now()), name, filters: { ...filters } }, ...savedViews].slice(0, 6);
    try { localStorage.setItem(storageKey, JSON.stringify({ views: next, last: filters })); setSavedViews(next); setNotice("Vue enregistrée sur cet appareil pour votre compte."); }
    catch { setError("Le stockage de cet appareil est indisponible. La vue n’a pas pu être enregistrée."); }
  };
  const hasNext = groups.some((group) => (group.total ?? 0) > page * 20);
  const total = groups.reduce((count, group) => count + (group.total ?? 0), 0);
  return <>
    <PageHeader eyebrow="TV+A OS / Administration générale" title={mode === "actions" ? "Centre d’actions" : mode === "search" ? "Recherche globale" : "Dossiers opérationnels"} description={mode === "actions" ? "Accès à valider, validations éditoriales, retards et incidents à traiter." : "Consultez les listes filtrées, puis ouvrez l’outil métier pour intervenir."} actions={<button className={button} onClick={() => void load()} disabled={loading}>Actualiser</button>} />
    <div className="space-y-5 p-5 lg:p-8">
      <section className="rounded-xl border border-slate-200 bg-white p-4"><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <label className="space-y-1 text-xs font-semibold text-slate-600">Périmètre<select className={`${field} w-full`} value={filters.filter} onChange={(event) => updateFilters({ filter: event.target.value, group: "" })}><option value="all">Tous les dossiers</option>{CONTROL_FILTERS.filter((entry) => mode !== "actions" || !["sujets", "emissions"].includes(entry.value)).map((entry) => <option key={entry.value} value={entry.value}>{entry.label}</option>)}</select></label>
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
