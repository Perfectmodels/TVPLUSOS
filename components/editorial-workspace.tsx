"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { PageHeader } from "@/components/page-header";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { authenticatedRequest } from "@/lib/api-client";
import {
  canManageEditorial,
  EVENT_STATUSES,
  isOneOf,
  SOURCE_RELIABILITY,
  SOURCE_TYPES,
  VERIFICATION_OUTCOMES,
  WATCH_STATUSES,
  WATCH_URGENCIES,
  type EditorialEventStatus,
  type SourceReliability,
  type SourceType,
  type VerificationOutcome,
  type WatchStatus,
  type WatchUrgency,
} from "@/lib/editorial";
import { useTeamStore } from "@/lib/store";
import { hasBusinessRole } from "@/lib/types";

type Source = {
  id: string;
  name: string;
  source_type: SourceType;
  url: string;
  country: string;
  reliability: SourceReliability;
  confidential: boolean;
  notes: string;
};

type Verification = {
  id: string;
  method: string;
  outcome: VerificationOutcome;
  notes: string;
  evidence_url: string;
  created_at: string;
};

type WatchItem = {
  id: string;
  title: string;
  content: string;
  summary: string;
  source_url: string;
  country: string;
  urgency: WatchUrgency;
  reliability: SourceReliability;
  status: WatchStatus;
  detected_at: string;
  created_by: string | null;
  sources: Source[];
  sourceIds: string[];
  verifications: Verification[];
};

type EditorialEvent = {
  id: string;
  title: string;
  description: string;
  country: string;
  location: string;
  priority: "normale" | "importante" | "urgente" | "critique";
  status: EditorialEventStatus;
  watchItemIds: string[];
  created_at: string;
};

type Overview = { sources: Source[]; watchItems: WatchItem[]; events: EditorialEvent[] };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isSource(value: unknown): value is Source {
  return isRecord(value) && typeof value.id === "string" && typeof value.name === "string" &&
    isOneOf(SOURCE_TYPES, value.source_type) && typeof value.url === "string" &&
    typeof value.country === "string" && isOneOf(SOURCE_RELIABILITY, value.reliability) &&
    typeof value.confidential === "boolean" && typeof value.notes === "string";
}

function isVerification(value: unknown): value is Verification {
  return isRecord(value) && typeof value.id === "string" && typeof value.method === "string" &&
    isOneOf(VERIFICATION_OUTCOMES, value.outcome) && typeof value.notes === "string" &&
    typeof value.evidence_url === "string" && typeof value.created_at === "string";
}

function isWatchItem(value: unknown): value is WatchItem {
  return isRecord(value) && typeof value.id === "string" && typeof value.title === "string" &&
    typeof value.content === "string" && typeof value.summary === "string" &&
    typeof value.source_url === "string" && typeof value.country === "string" &&
    isOneOf(WATCH_URGENCIES, value.urgency) && isOneOf(SOURCE_RELIABILITY, value.reliability) &&
    isOneOf(WATCH_STATUSES, value.status) && typeof value.detected_at === "string" &&
    (typeof value.created_by === "string" || value.created_by === null) &&
    Array.isArray(value.sources) && value.sources.every(isSource) &&
    Array.isArray(value.sourceIds) && value.sourceIds.every((id) => typeof id === "string") &&
    Array.isArray(value.verifications) && value.verifications.every(isVerification);
}

function isEvent(value: unknown): value is EditorialEvent {
  return isRecord(value) && typeof value.id === "string" && typeof value.title === "string" &&
    typeof value.description === "string" && typeof value.country === "string" &&
    typeof value.location === "string" && typeof value.priority === "string" &&
    isOneOf(EVENT_STATUSES, value.status) && Array.isArray(value.watchItemIds) &&
    value.watchItemIds.every((id) => typeof id === "string") && typeof value.created_at === "string";
}

function isOverview(value: unknown): value is Overview {
  return isRecord(value) && Array.isArray(value.sources) && value.sources.every(isSource) &&
    Array.isArray(value.watchItems) && value.watchItems.every(isWatchItem) &&
    Array.isArray(value.events) && value.events.every(isEvent);
}

const labelFor = (values: readonly { value: string; label: string }[], value: string) =>
  values.find((item) => item.value === value)?.label ?? value;

const dateTime = (value: string) =>
  new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));

const STATUS_STYLE: Record<WatchStatus, string> = {
  nouveau: "bg-blue-50 text-blue-700",
  a_examiner: "bg-slate-100 text-slate-700",
  en_verification: "bg-amber-50 text-amber-800",
  retenu: "bg-emerald-50 text-emerald-700",
  rejete: "bg-red-50 text-red-700",
  fusionne: "bg-violet-50 text-violet-700",
  transforme: "bg-indigo-50 text-indigo-700",
  archive: "bg-slate-100 text-slate-500",
};

const URGENCY_STYLE: Record<WatchUrgency, string> = {
  faible: "text-slate-500",
  normale: "text-slate-600",
  importante: "text-amber-700",
  urgente: "text-red-700",
};

export function EditorialWorkspace() {
  const appRole = useTeamStore((state) => state.appRole);
  const roleMetiers = useTeamStore((state) => state.roleMetiers);
  const canManage = canManageEditorial(appRole, roleMetiers);
  const canVerify = canManage || hasBusinessRole(roleMetiers, "journaliste") || hasBusinessRole(roleMetiers, "correspondant");
  const [data, setData] = useState<Overview>({ sources: [], watchItems: [], events: [] });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<WatchStatus | "all">("all");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [sourceFormOpen, setSourceFormOpen] = useState(false);
  const [sourceForm, setSourceForm] = useState({
    name: "", sourceType: "media" as SourceType, url: "", country: "",
    reliability: "inconnue" as SourceReliability, confidential: false, alias: "", notes: "",
  });
  const [watchForm, setWatchForm] = useState({
    title: "", content: "", summary: "", sourceUrl: "", country: "",
    urgency: "normale" as WatchUrgency, reliability: "inconnue" as SourceReliability,
    sourceIds: [] as string[],
  });
  const [verificationTarget, setVerificationTarget] = useState<string | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<WatchItem | null>(null);
  const [verificationForm, setVerificationForm] = useState({
    method: "", outcome: "partielle" as VerificationOutcome, notes: "", evidenceUrl: "",
  });
  const [eventFormOpen, setEventFormOpen] = useState(false);
  const [eventForm, setEventForm] = useState({ title: "", description: "", country: "", location: "", priority: "normale" as EditorialEvent["priority"] });
  const [rssArticles, setRssArticles] = useState<Array<{ id: string; title: string; link: string; description: string; publishedAt: string; source: string; category: string; country: string; feedName: string; remixed: { title: string; summary: string; content: string }; angles?: Array<{ key: string; label: string; title: string; brief: string }> }>>([]);
  const [rssLoading, setRssLoading] = useState(false);
  const [rssError, setRssError] = useState<string | null>(null);
  const [rssLastRefresh, setRssLastRefresh] = useState<string | null>(null);
  const [rssAutoRefresh, setRssAutoRefresh] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const payload = await authenticatedRequest("/api/editorial/overview");
      if (!isOverview(payload)) throw new Error("Les données de veille reçues sont invalides.");
      setData(payload);
      setSelectedIds((current) => current.filter((id) => payload.watchItems.some((item) => item.id === id && item.status !== "transforme")));
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Impossible de charger la veille éditoriale.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const loadRss = useCallback(async () => {
    setRssLoading(true);
    setRssError(null);
    try {
      const response = await authenticatedRequest("/api/rss/sync");
      if (!isRecord(response)) throw new Error("Réponse RSS invalide.");
      setRssArticles(Array.isArray(response.articles) ? response.articles : []);
      setRssLastRefresh(typeof response.refreshedAt === "string" ? response.refreshedAt : new Date().toISOString());
    } catch (rssLoadError) {
      setRssError(rssLoadError instanceof Error ? rssLoadError.message : "Erreur lors de la synchronisation RSS.");
    } finally {
      setRssLoading(false);
    }
  }, []);

  const importRssToCms = useCallback(async () => {
    setRssLoading(true);
    setRssError(null);
    try {
      const result = await authenticatedRequest("/api/rss/sync", { method: "POST" });
      if (!isRecord(result)) throw new Error("Réponse d'importation invalide.");
      const count = typeof result.created === "number" ? result.created : 0;
      setNotice(`${count} nouveau${count === 1 ? "" : "x"} brouillon${count === 1 ? "" : "s"} importé${count === 1 ? "" : "s"} dans le CMS.`);
      await load();
    } catch (error) {
      setRssError(error instanceof Error ? error.message : "Importation impossible.");
    } finally {
      setRssLoading(false);
    }
  }, [load]);

  useEffect(() => { void loadRss(); }, [loadRss]);

  useEffect(() => {
    if (!rssAutoRefresh) return;
    const interval = window.setInterval(() => void loadRss(), 30 * 60 * 1000);
    return () => window.clearInterval(interval);
  }, [rssAutoRefresh, loadRss]);

  const filteredItems = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase("fr");
    return data.watchItems.filter((item) =>
      (statusFilter === "all" || item.status === statusFilter) &&
      (!needle || [item.title, item.summary, item.content, item.country, ...item.sources.map((source) => source.name)]
        .join(" ").toLocaleLowerCase("fr").includes(needle)),
    );
  }, [data.watchItems, query, statusFilter]);

  const runAction = async (action: () => Promise<void>, success: string) => {
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await action();
      setNotice(success);
      await load();
      return true;
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : "L’opération n’a pas abouti.");
      return false;
    } finally {
      setSaving(false);
    }
  };

  const createSource = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    await runAction(async () => {
      await authenticatedRequest("/api/editorial/sources", {
        method: "POST", body: JSON.stringify(sourceForm),
      });
      setSourceForm({ name: "", sourceType: "media", url: "", country: "", reliability: "inconnue", confidential: false, alias: "", notes: "" });
      setSourceFormOpen(false);
    }, "La source a été ajoutée au répertoire.");
  };

  const createWatchItem = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    await runAction(async () => {
      await authenticatedRequest("/api/editorial/watch", {
        method: "POST", body: JSON.stringify(watchForm),
      });
      setWatchForm({ title: "", content: "", summary: "", sourceUrl: "", country: "", urgency: "normale", reliability: "inconnue", sourceIds: [] });
    }, "L’élément a été ajouté à la veille.");
  };

  const changeStatus = (item: WatchItem, status: WatchStatus) => runAction(async () => {
    await authenticatedRequest(`/api/editorial/watch/${encodeURIComponent(item.id)}`, {
      method: "PATCH", body: JSON.stringify({ status }),
    });
  }, `Statut mis à jour : ${labelFor(WATCH_STATUSES, status)}.`);

  const archiveItem = async (item: WatchItem) => {
    const archived = await runAction(async () => {
      await authenticatedRequest(`/api/editorial/watch/${encodeURIComponent(item.id)}`, { method: "DELETE" });
    }, "L’élément de veille a été archivé.");
    if (archived) setArchiveTarget(null);
  };

  const addVerification = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!verificationTarget) return;
    await runAction(async () => {
      await authenticatedRequest(`/api/editorial/watch/${encodeURIComponent(verificationTarget)}/verifications`, {
        method: "POST", body: JSON.stringify(verificationForm),
      });
      setVerificationTarget(null);
      setVerificationForm({ method: "", outcome: "partielle", notes: "", evidenceUrl: "" });
    }, "La vérification a été ajoutée à l’historique.");
  };

  const createEvent = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    await runAction(async () => {
      await authenticatedRequest("/api/editorial/events", {
        method: "POST", body: JSON.stringify({ ...eventForm, watchItemIds: selectedIds }),
      });
      setEventForm({ title: "", description: "", country: "", location: "", priority: "normale" });
      setEventFormOpen(false);
      setSelectedIds([]);
    }, "L’événement éditorial a été créé et soumis à validation.");
  };

  const updateEvent = (event: EditorialEvent, status: EditorialEventStatus) => runAction(async () => {
    await authenticatedRequest("/api/editorial/events", {
      method: "PATCH", body: JSON.stringify({ eventId: event.id, status }),
    });
  }, `Statut de l’événement mis à jour : ${labelFor(EVENT_STATUSES, status)}.`);

  const toggleSource = (sourceId: string) => setWatchForm((current) => ({
    ...current,
    sourceIds: current.sourceIds.includes(sourceId)
      ? current.sourceIds.filter((id) => id !== sourceId)
      : [...current.sourceIds, sourceId],
  }));

  const toggleEventItem = (itemId: string) => setSelectedIds((current) =>
    current.includes(itemId) ? current.filter((id) => id !== itemId) : [...current, itemId],
  );

  // RSS articles are now automatically integrated into CMS and veille via the sync endpoint.

  const newItems = data.watchItems.filter((item) => item.status === "nouveau" || item.status === "a_examiner").length;
  const verificationItems = data.watchItems.filter((item) => item.status === "en_verification").length;
  const urgentItems = data.watchItems.filter((item) => item.urgency === "urgente" && item.status !== "archive" && item.status !== "rejete").length;

  return (
    <>
      <PageHeader
        eyebrow="Cycle éditorial · Sources et qualification"
        title="Veille éditoriale"
        description="Centralisez les informations détectées, identifiez leurs sources et consignez les vérifications avant arbitrage."
        actions={<button type="button" onClick={() => void load()} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-navy hover:bg-slate-50">Actualiser</button>}
      />

      <div className="space-y-6 p-5 sm:p-8">
        {(error || notice) && <div role={error ? "alert" : "status"} className={`rounded-xl border px-4 py-3 text-sm ${error ? "border-red-200 bg-red-50 text-red-800" : "border-emerald-200 bg-emerald-50 text-emerald-800"}`}>{error || notice}</div>}

        <section aria-label="Indicateurs de veille" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Metric label="Éléments à examiner" value={newItems} />
          <Metric label="En vérification" value={verificationItems} />
          <Metric label="Urgents à traiter" value={urgentItems} danger={urgentItems > 0} />
          <Metric label="Événements éditoriaux" value={data.events.length} />
        </section>

        <div className="grid gap-6 xl:grid-cols-[minmax(0,1.45fr)_minmax(300px,0.75fr)]">
          <section className="rounded-card border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="mb-4">
              <h2 className="text-lg font-bold text-navy">Nouvel élément de veille</h2>
              <p className="mt-1 text-sm text-slate-500">Une information saisie reste non vérifiée tant qu’un professionnel n’a pas documenté ses contrôles.</p>
            </div>
            <form onSubmit={createWatchItem} className="grid gap-3 md:grid-cols-2">
              <label className="space-y-1 text-sm font-semibold text-slate-700 md:col-span-2">Titre de l’information
                <input required maxLength={200} value={watchForm.title} onChange={(e) => setWatchForm({ ...watchForm, title: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal" placeholder="Que s’est-il passé ?" />
              </label>
              <label className="space-y-1 text-sm font-semibold text-slate-700">Résumé
                <textarea rows={2} maxLength={2000} value={watchForm.summary} onChange={(e) => setWatchForm({ ...watchForm, summary: e.target.value })} className="w-full resize-y rounded-lg border border-slate-300 px-3 py-2.5 font-normal" placeholder="Synthèse courte" />
              </label>
              <label className="space-y-1 text-sm font-semibold text-slate-700">Pays / zone
                <input maxLength={100} value={watchForm.country} onChange={(e) => setWatchForm({ ...watchForm, country: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal" placeholder="Gabon" />
              </label>
              <label className="space-y-1 text-sm font-semibold text-slate-700 md:col-span-2">Éléments recueillis
                <textarea rows={4} maxLength={12000} value={watchForm.content} onChange={(e) => setWatchForm({ ...watchForm, content: e.target.value })} className="w-full resize-y rounded-lg border border-slate-300 px-3 py-2.5 font-normal" placeholder="Détails, contexte, citations ou éléments à vérifier" />
              </label>
              <label className="space-y-1 text-sm font-semibold text-slate-700">Lien source
                <input type="url" value={watchForm.sourceUrl} onChange={(e) => setWatchForm({ ...watchForm, sourceUrl: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal" placeholder="https://…" />
              </label>
              <label className="space-y-1 text-sm font-semibold text-slate-700">Urgence
                <select value={watchForm.urgency} onChange={(e) => { if (isOneOf(WATCH_URGENCIES, e.target.value)) setWatchForm({ ...watchForm, urgency: e.target.value }); }} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-normal">
                  {WATCH_URGENCIES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
                </select>
              </label>
              <label className="space-y-1 text-sm font-semibold text-slate-700">Fiabilité estimée
                <select value={watchForm.reliability} onChange={(e) => { if (isOneOf(SOURCE_RELIABILITY, e.target.value)) setWatchForm({ ...watchForm, reliability: e.target.value }); }} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-normal">
                  {SOURCE_RELIABILITY.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
                </select>
              </label>
              {data.sources.length > 0 && (
                <fieldset className="space-y-2 md:col-span-2">
                  <legend className="text-sm font-semibold text-slate-700">Sources identifiées</legend>
                  <div className="flex flex-wrap gap-2">
                    {data.sources.map((source) => (
                      <label key={source.id} className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-700">
                        <input type="checkbox" checked={watchForm.sourceIds.includes(source.id)} onChange={() => toggleSource(source.id)} />
                        {source.name}{source.confidential ? " · confidentielle" : ""}
                      </label>
                    ))}
                  </div>
                </fieldset>
              )}
              <div className="flex justify-end md:col-span-2">
                <button type="submit" disabled={saving} className="rounded-lg bg-accent px-5 py-2.5 text-sm font-semibold text-white hover:bg-navy-3 disabled:opacity-50">{saving ? "Enregistrement…" : "Ajouter à la veille"}</button>
              </div>
            </form>
          </section>

          <aside className="space-y-6">
            <section className="rounded-card border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <div className="flex items-start justify-between gap-3">
                <div><h2 className="text-lg font-bold text-navy">Répertoire des sources</h2><p className="mt-1 text-sm text-slate-500">{data.sources.length} source{data.sources.length === 1 ? "" : "s"} active{data.sources.length === 1 ? "" : "s"}</p></div>
                {canManage && <button type="button" onClick={() => setSourceFormOpen((open) => !open)} className="shrink-0 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-navy">{sourceFormOpen ? "Fermer" : "+ Source"}</button>}
              </div>
              {sourceFormOpen && canManage && (
                <form onSubmit={createSource} className="mt-4 space-y-3 border-t border-slate-100 pt-4">
                  <label className="block space-y-1 text-xs font-semibold text-slate-700">Nom de la source
                    <input required maxLength={180} value={sourceForm.name} onChange={(e) => setSourceForm({ ...sourceForm, name: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" />
                  </label>
                  <label className="block space-y-1 text-xs font-semibold text-slate-700">Type
                    <select value={sourceForm.sourceType} onChange={(e) => { if (isOneOf(SOURCE_TYPES, e.target.value)) setSourceForm({ ...sourceForm, sourceType: e.target.value }); }} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal">
                      {SOURCE_TYPES.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}
                    </select>
                  </label>
                  <label className="block space-y-1 text-xs font-semibold text-slate-700">URL
                    <input type="url" value={sourceForm.url} onChange={(e) => setSourceForm({ ...sourceForm, url: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" placeholder="https://…" />
                  </label>
                  <label className="block space-y-1 text-xs font-semibold text-slate-700">Fiabilité habituelle
                    <select value={sourceForm.reliability} onChange={(e) => { if (isOneOf(SOURCE_RELIABILITY, e.target.value)) setSourceForm({ ...sourceForm, reliability: e.target.value }); }} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal">
                      {SOURCE_RELIABILITY.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
                    </select>
                  </label>
                  <label className="flex items-center gap-2 text-xs font-medium text-slate-700"><input type="checkbox" checked={sourceForm.confidential} onChange={(e) => setSourceForm({ ...sourceForm, confidential: e.target.checked })} />Source confidentielle</label>
                  {sourceForm.confidential && <label className="block space-y-1 text-xs font-semibold text-slate-700">Alias visible
                    <input required maxLength={180} value={sourceForm.alias} onChange={(e) => setSourceForm({ ...sourceForm, alias: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" placeholder="Source institutionnelle A" />
                  </label>}
                  <button type="submit" disabled={saving} className="w-full rounded-lg bg-navy px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Enregistrer la source</button>
                </form>
              )}
              <ul className="mt-4 divide-y divide-slate-100">
                {data.sources.slice(0, 8).map((source) => (
                  <li key={source.id} className="flex items-start justify-between gap-3 py-3">
                    <div className="min-w-0"><div className="truncate text-sm font-semibold text-navy">{source.name}</div><div className="mt-0.5 text-xs text-slate-500">{labelFor(SOURCE_TYPES, source.source_type)} · fiabilité {labelFor(SOURCE_RELIABILITY, source.reliability)}</div></div>
                    {source.confidential && <span className="shrink-0 rounded-full bg-amber-50 px-2 py-1 text-[10px] font-semibold text-amber-800">Confidentielle</span>}
                  </li>
                ))}
                {!data.sources.length && <li className="py-4 text-sm text-slate-500">Aucune source enregistrée.</li>}
              </ul>
            </section>

            <section className="rounded-card border border-blue-100 bg-blue-50/60 p-5 sm:p-6">
              <div className="text-xs font-bold uppercase tracking-wider text-blue-800">Principe éditorial</div>
              <p className="mt-2 text-sm leading-6 text-slate-700">La fiabilité estimée d’une source n’est pas une preuve de véracité. Consignez les recoupements et les éléments qui justifient chaque conclusion.</p>
            </section>
          </aside>
        </div>

        <section className="overflow-hidden rounded-card border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col gap-3 border-b border-slate-100 p-5 lg:flex-row lg:items-center">
            <div className="flex-1"><h2 className="text-lg font-bold text-navy">Éléments de veille</h2><p className="mt-1 text-sm text-slate-500">{data.watchItems.length} éléments actifs · les nouveaux éléments ne sont pas considérés comme vérifiés</p></div>
            <input aria-label="Rechercher dans la veille" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Rechercher une information…" className="rounded-lg border border-slate-300 px-3 py-2 text-sm lg:w-64" />
            <select aria-label="Filtrer par statut" value={statusFilter} onChange={(e) => setStatusFilter(isOneOf(WATCH_STATUSES, e.target.value) ? e.target.value : "all")} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
              <option value="all">Tous les statuts</option>{WATCH_STATUSES.map((status) => <option key={status.value} value={status.value}>{status.label}</option>)}
            </select>
          </div>
          {canManage && selectedIds.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-blue-100 bg-blue-50/70 px-5 py-3">
              <span className="text-sm font-semibold text-blue-900">{selectedIds.length} élément{selectedIds.length === 1 ? "" : "s"} sélectionné{selectedIds.length === 1 ? "" : "s"}</span>
              <button type="button" onClick={() => { const first = data.watchItems.find((item) => selectedIds.includes(item.id)); setEventForm({ title: first?.title ?? "", description: first?.summary || first?.content.slice(0, 400) || "", country: first?.country ?? "", location: "", priority: first?.urgency === "urgente" ? "urgente" : "normale" }); setEventFormOpen(true); }} className="rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-white">Transformer en événement</button>
            </div>
          )}
          {loading ? <p className="p-8 text-center text-sm text-slate-500">Chargement des éléments éditoriaux…</p> : filteredItems.length === 0 ? <p className="p-8 text-center text-sm text-slate-500">Aucun élément ne correspond à ces critères.</p> : (
            <ul className="divide-y divide-slate-100">
              {filteredItems.map((item) => (
                <li key={item.id} className="p-5 sm:p-6">
                  <article>
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${STATUS_STYLE[item.status]}`}>{labelFor(WATCH_STATUSES, item.status)}</span>
                          <span className={`text-xs font-bold ${URGENCY_STYLE[item.urgency]}`}>{labelFor(WATCH_URGENCIES, item.urgency)} priorité</span>
                          <span className="text-xs text-slate-500">Fiabilité estimée : {labelFor(SOURCE_RELIABILITY, item.reliability)}</span>
                          <time className="text-xs text-slate-400">{dateTime(item.detected_at)}</time>
                        </div>
                        <h3 className="mt-2 text-lg font-bold text-navy">{item.title}</h3>
                        {item.summary && <p className="mt-1 text-sm font-medium text-slate-700">{item.summary}</p>}
                        {item.content && <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-600">{item.content}</p>}
                        <div className="mt-3 flex flex-wrap gap-2 text-xs">
                          {item.country && <span className="rounded-md bg-slate-100 px-2 py-1 text-slate-600">{item.country}</span>}
                          {item.sources.map((source) => <span key={source.id} className="rounded-md bg-blue-50 px-2 py-1 text-blue-800">Source · {source.name}{source.confidential ? " (confidentielle)" : ""}</span>)}
                          {item.source_url && <a href={item.source_url} target="_blank" rel="noreferrer" className="rounded-md bg-slate-100 px-2 py-1 text-accent underline">Ouvrir la référence</a>}
                          {!item.sources.length && !item.source_url && <span className="text-amber-700">Source à identifier</span>}
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2 lg:max-w-[300px] lg:justify-end">
                        {canManage && item.status !== "transforme" && <label className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700"><input type="checkbox" checked={selectedIds.includes(item.id)} onChange={() => toggleEventItem(item.id)} />Sélection événement</label>}
                        {canVerify && item.status !== "transforme" && item.status !== "archive" && <button type="button" onClick={() => { setVerificationTarget(verificationTarget === item.id ? null : item.id); setVerificationForm({ method: "", outcome: "partielle", notes: "", evidenceUrl: "" }); }} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-navy">Consigner une vérification</button>}
                        {hasBusinessRole(roleMetiers, "journaliste") && (item.status === "nouveau" || item.status === "a_examiner") && <button type="button" disabled={saving} onClick={() => void changeStatus(item, "en_verification")} className="rounded-lg bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">Démarrer la vérification</button>}
                        {canManage && item.status !== "transforme" && item.status !== "archive" && <button type="button" disabled={saving} onClick={() => void changeStatus(item, item.status === "retenu" ? "a_examiner" : "retenu")} className="rounded-lg bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">{item.status === "retenu" ? "À réexaminer" : "Retenir"}</button>}
                        {canManage && item.status !== "archive" && <button type="button" disabled={saving} onClick={() => { setError(null); setArchiveTarget(item); }} className="rounded-lg px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50">Archiver</button>}
                      </div>
                    </div>

                    {verificationTarget === item.id && (
                      <form onSubmit={addVerification} className="mt-5 grid gap-3 rounded-xl border border-amber-100 bg-amber-50/50 p-4 md:grid-cols-2">
                        <div className="md:col-span-2"><h4 className="font-bold text-navy">Nouvelle vérification</h4><p className="mt-1 text-xs text-slate-500">Les résultats précédents sont conservés dans l’historique.</p></div>
                        <label className="space-y-1 text-xs font-semibold text-slate-700">Méthode / contrôle
                          <input required maxLength={100} value={verificationForm.method} onChange={(e) => setVerificationForm({ ...verificationForm, method: e.target.value })} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal" placeholder="Recoupement avec une source indépendante" />
                        </label>
                        <label className="space-y-1 text-xs font-semibold text-slate-700">Résultat
                          <select value={verificationForm.outcome} onChange={(e) => { if (isOneOf(VERIFICATION_OUTCOMES, e.target.value)) setVerificationForm({ ...verificationForm, outcome: e.target.value }); }} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal">{VERIFICATION_OUTCOMES.map((result) => <option key={result.value} value={result.value}>{result.label}</option>)}</select>
                        </label>
                        <label className="space-y-1 text-xs font-semibold text-slate-700">Notes et éléments de preuve
                          <textarea rows={2} maxLength={4000} value={verificationForm.notes} onChange={(e) => setVerificationForm({ ...verificationForm, notes: e.target.value })} className="w-full resize-y rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal" />
                        </label>
                        <label className="space-y-1 text-xs font-semibold text-slate-700">Lien justificatif
                          <input type="url" value={verificationForm.evidenceUrl} onChange={(e) => setVerificationForm({ ...verificationForm, evidenceUrl: e.target.value })} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal" placeholder="https://…" />
                        </label>
                        <div className="flex justify-end gap-2 md:col-span-2"><button type="button" onClick={() => setVerificationTarget(null)} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700">Annuler</button><button type="submit" disabled={saving} className="rounded-lg bg-navy px-4 py-2 text-xs font-semibold text-white">Enregistrer la vérification</button></div>
                      </form>
                    )}

                    {!!item.verifications.length && (
                      <details className="mt-4 rounded-xl bg-slate-50 px-4 py-3">
                        <summary className="cursor-pointer text-sm font-semibold text-navy">Historique de vérification ({item.verifications.length})</summary>
                        <ol className="mt-3 space-y-3">
                          {item.verifications.map((verification) => <li key={verification.id} className="border-l-2 border-blue-200 pl-3">
                            <div className="flex flex-wrap justify-between gap-2 text-xs"><strong className="text-navy">{labelFor(VERIFICATION_OUTCOMES, verification.outcome)} · {verification.method}</strong><time className="text-slate-400">{dateTime(verification.created_at)}</time></div>
                            {verification.notes && <p className="mt-1 whitespace-pre-wrap text-sm text-slate-600">{verification.notes}</p>}
                            {verification.evidence_url && <a href={verification.evidence_url} target="_blank" rel="noreferrer" className="mt-1 inline-block text-xs text-accent underline">Consulter la preuve</a>}
                          </li>)}
                        </ol>
                      </details>
                    )}
                  </article>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="overflow-hidden rounded-card border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
            <div><h2 className="text-lg font-bold text-navy">Événements éditoriaux</h2><p className="mt-1 text-sm text-slate-500">Les événements issus de la veille conservent le lien avec les éléments sources.</p></div>
            {canManage && <button type="button" onClick={() => { setSelectedIds([]); setEventForm({ title: "", description: "", country: "", location: "", priority: "normale" }); setEventFormOpen(true); }} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-navy">+ Créer un événement</button>}
          </div>
          {!data.events.length ? <p className="p-6 text-sm text-slate-500">Aucun événement éditorial créé.</p> : <ul className="divide-y divide-slate-100">{data.events.map((event) => <li key={event.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div><div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold text-navy">{event.title}</h3><span className="rounded-full bg-blue-50 px-2.5 py-1 text-[10px] font-semibold text-blue-800">{labelFor(EVENT_STATUSES, event.status)}</span><span className="text-xs text-slate-500">Priorité {event.priority}</span></div>{event.description && <p className="mt-1 text-sm text-slate-600">{event.description}</p>}<p className="mt-1 text-xs text-slate-400">{[event.country, event.location].filter(Boolean).join(" · ") || "Zone à préciser"} · {event.watchItemIds.length} élément{event.watchItemIds.length === 1 ? "" : "s"} de veille</p></div>
            {canManage && <select aria-label={`Statut de ${event.title}`} disabled={saving} value={event.status} onChange={(e) => { if (isOneOf(EVENT_STATUSES, e.target.value)) void updateEvent(event, e.target.value); }} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"><option value={event.status}>{labelFor(EVENT_STATUSES, event.status)}</option>{EVENT_STATUSES.filter((status) => status.value !== event.status).map((status) => <option key={status.value} value={status.value}>{status.label}</option>)}</select>}
          </li>)}</ul>}
        </section>

        <section className="overflow-hidden rounded-card border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
            <div>
              <h2 className="text-lg font-bold text-navy">Flux RSS — Veille automatique</h2>
              <p className="mt-1 text-sm text-slate-500">
                Articles extraits et remixés automatiquement depuis les flux configurés. Actualisation toutes les 5 minutes, sans écriture en base.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => setRssAutoRefresh((v) => !v)} className={`rounded-lg border px-3 py-2 text-xs font-semibold ${rssAutoRefresh ? "border-emerald-300 bg-emerald-50 text-emerald-800" : "border-slate-300 text-navy"}`}>
                {rssAutoRefresh ? "Auto-actualisation active" : "Auto-actualisation désactivée"}
              </button>
              <button type="button" onClick={() => void importRssToCms()} disabled={rssLoading} className="rounded-lg border border-blue-300 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-800 disabled:opacity-50">Importer dans le CMS</button>
              <button type="button" onClick={() => void loadRss()} disabled={rssLoading} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-navy hover:bg-slate-50 disabled:opacity-50">
                {rssLoading ? "Chargement…" : "Actualiser"}
              </button>
            </div>
          </div>
          {rssError && <p role="alert" className="border-b border-red-100 bg-red-50 px-5 py-3 text-sm text-red-700">{rssError}</p>}
          {rssLastRefresh && <p className="border-b border-slate-100 px-5 py-2 text-xs text-slate-400">Dernière actualisation : {new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeStyle: "short" }).format(new Date(rssLastRefresh))} · {rssArticles.length} article{rssArticles.length === 1 ? "" : "s"} détecté{rssArticles.length === 1 ? "" : "s"}</p>}
          {rssLoading && !rssArticles.length ? <p className="p-8 text-center text-sm text-slate-500">Chargement des flux RSS…</p> : !rssArticles.length ? <p className="p-8 text-center text-sm text-slate-500">Aucun article disponible dans les flux configurés.</p> : (
            <ul className="divide-y divide-slate-100">
              {rssArticles.slice(0, 20).map((article) => (
                <li key={article.id} className="p-5 sm:px-6">
                  <article>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-blue-50 px-2.5 py-1 text-[10px] font-semibold text-blue-800">{article.source}</span>
                      <span className="text-[10px] text-slate-400">{article.category} · {article.country}</span>
                      <time className="text-[10px] text-slate-400">{new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeStyle: "short" }).format(new Date(article.publishedAt))}</time>
                      {article.link && <a href={article.link} target="_blank" rel="noreferrer" className="text-[10px] text-accent underline">Source originale ↗</a>}
                    </div>
                    <h3 className="mt-2 text-sm font-bold text-navy">{article.remixed.title}</h3>
                    <p className="mt-1 text-xs leading-5 text-slate-600">{article.remixed.summary}</p>
                    {article.angles?.length ? <div className="mt-3 space-y-1 rounded-lg bg-blue-50 p-3 text-xs text-navy"><strong>Angles de traitement possibles</strong>{article.angles.map(angle => <p key={angle.key}><span className="font-semibold">{angle.label} :</span> {angle.title}</p>)}</div> : null}
                    <div className="mt-3 flex flex-wrap gap-2">
                      <a href="/cms" className="rounded-lg border border-blue-300 px-3 py-2 text-xs font-semibold text-blue-800">Ouvrir la rédaction CMS</a>
                      <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-semibold text-emerald-800">Proposition de veille · vérifier dans le CMS</span>
                      <button type="button" onClick={() => { setWatchForm({ title: article.remixed.title, content: article.remixed.content, summary: article.remixed.summary, sourceUrl: article.link, country: article.country, urgency: "normale", reliability: "moyenne", sourceIds: [] }); window.scrollTo({ top: 0, behavior: "smooth" }); }} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-navy">Pré-remplir le formulaire</button>
                    </div>
                  </article>
                </li>
              ))}
            </ul>
          )}
        </section>

        {eventFormOpen && canManage && (
          <div role="dialog" aria-modal="true" aria-labelledby="event-form-title" className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/60 p-4">
            <form onSubmit={createEvent} className="max-h-[90vh] w-full max-w-xl space-y-4 overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
              <div><h2 id="event-form-title" className="text-xl font-black text-navy">Créer un événement éditorial</h2><p className="mt-1 text-sm text-slate-500">L’événement est soumis à validation humaine. Les éléments sélectionnés y seront rattachés.</p></div>
              <label className="block space-y-1 text-sm font-semibold text-slate-700">Titre
                <input required maxLength={200} value={eventForm.title} onChange={(e) => setEventForm({ ...eventForm, title: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal" />
              </label>
              <label className="block space-y-1 text-sm font-semibold text-slate-700">Description
                <textarea rows={3} maxLength={4000} value={eventForm.description} onChange={(e) => setEventForm({ ...eventForm, description: e.target.value })} className="w-full resize-y rounded-lg border border-slate-300 px-3 py-2.5 font-normal" />
              </label>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="space-y-1 text-sm font-semibold text-slate-700">Pays
                  <input maxLength={100} value={eventForm.country} onChange={(e) => setEventForm({ ...eventForm, country: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal" />
                </label>
                <label className="space-y-1 text-sm font-semibold text-slate-700">Lieu
                  <input maxLength={180} value={eventForm.location} onChange={(e) => setEventForm({ ...eventForm, location: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal" />
                </label>
              </div>
              <label className="block space-y-1 text-sm font-semibold text-slate-700">Priorité
                <select value={eventForm.priority} onChange={(e) => setEventForm({ ...eventForm, priority: e.target.value as EditorialEvent["priority"] })} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-normal"><option value="normale">Normale</option><option value="importante">Importante</option><option value="urgente">Urgente</option><option value="critique">Critique</option></select>
              </label>
              <p className="text-xs text-slate-500">{selectedIds.length ? `${selectedIds.length} élément(s) de veille seront liés à cet événement.` : "Événement créé sans élément de veille lié."}</p>
              <div className="flex justify-end gap-3"><button type="button" onClick={() => setEventFormOpen(false)} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700">Annuler</button><button type="submit" disabled={saving} className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{saving ? "Création…" : "Créer · à valider"}</button></div>
            </form>
          </div>
        )}
      </div>
      <ConfirmDialog
        open={!!archiveTarget}
        title="Archiver cet élément de veille ?"
        description={archiveTarget ? `« ${archiveTarget.title} » sera retiré de la veille active. Son historique et ses vérifications seront conservés.` : "L’élément sera archivé."}
        confirmLabel="Archiver"
        pending={saving}
        error={error}
        onCancel={() => setArchiveTarget(null)}
        onConfirm={() => { if (archiveTarget) void archiveItem(archiveTarget); }}
      />
    </>
  );
}

function Metric({ label, value, danger = false }: { label: string; value: number; danger?: boolean }) {
  return <div className="rounded-card border border-slate-200 bg-white p-5 shadow-sm"><div className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</div><div className={`mt-2 text-3xl font-black ${danger ? "text-rec" : "text-navy"}`}>{value}</div></div>;
}
