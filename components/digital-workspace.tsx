"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { PageHeader } from "@/components/page-header";
import { authenticatedRequest } from "@/lib/api-client";
import { canManageEditorial, isOneOf } from "@/lib/editorial";
import { DIGITAL_PLATFORMS, isDigitalValue, PUBLICATION_STATUSES } from "@/lib/digital";
import { useTeamStore } from "@/lib/store";
import { hasBusinessRole } from "@/lib/types";
import { DigitalPlanning } from "@/components/digital-planning";
import { DIGITAL_CHECKS, DIGITAL_TEMPLATES, DIGITAL_TRANSITIONS } from "@/lib/digital-workflow";

type EventOption = { id: string; kind: "event" | "subject"; title: string; text: string; status: string };
type Publication = {
  id: string; event_id: string | null; subject_id: string | null; platform: string; title: string;
  body: string; status: string; scheduled_at: string | null; validated_at: string | null;
  published_at: string | null; published_url: string; review_note: string; created_by: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isEvent(value: unknown): value is EventOption {
  return isRecord(value) && typeof value.id === "string" && typeof value.title === "string" &&
    (value.kind === "event" || value.kind === "subject") && typeof value.text === "string" && typeof value.status === "string";
}

function isPublication(value: unknown): value is Publication {
  return isRecord(value) && typeof value.id === "string" &&
    (typeof value.event_id === "string" || value.event_id === null) &&
    (typeof value.subject_id === "string" || value.subject_id === null) &&
    isDigitalValue(DIGITAL_PLATFORMS, value.platform) && typeof value.title === "string" &&
    typeof value.body === "string" && isOneOf(PUBLICATION_STATUSES, value.status) &&
    (typeof value.scheduled_at === "string" || value.scheduled_at === null) &&
    (typeof value.validated_at === "string" || value.validated_at === null) &&
    (typeof value.published_at === "string" || value.published_at === null) &&
    typeof value.published_url === "string" && typeof value.review_note === "string" &&
    typeof value.created_by === "string";
}

function dateTime(value: string | null) {
  return value ? new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value)) : "À programmer";
}

const label = (values: readonly { value: string; label: string }[], value: string) =>
  values.find((item) => item.value === value)?.label ?? value;

export function DigitalWorkspace() {
  const appRole = useTeamStore((state) => state.appRole);
  const roleMetiers = useTeamStore((state) => state.roleMetiers);
  const userId = useTeamStore((state) => state.userId);
  const canManage = canManageEditorial(appRole, roleMetiers);
  const canDraft = canManage || hasBusinessRole(roleMetiers, "community_manager");
  const [publications, setPublications] = useState<Publication[]>([]);
  const [events, setEvents] = useState<EventOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState({ eventId: "", platform: "site", title: "", body: "", scheduledAt: "" });
  const [publishLinks, setPublishLinks] = useState<Record<string, string>>({});
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [checks, setChecks] = useState<Record<string, string[]>>({});
  const [confirmed, setConfirmed] = useState<Record<string, boolean>>({});
  const [editing, setEditing] = useState<Publication | null>(null);
  const [editForm, setEditForm] = useState({ title: "", body: "", scheduledAt: "" });
  const [template, setTemplate] = useState("");
  const [total, setTotal] = useState(0);
  const [refreshedAt, setRefreshedAt] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [publicationPayload, eventPayload] = await Promise.all([
        authenticatedRequest("/api/editorial/publications"),
        authenticatedRequest("/api/editorial/digital-sources"),
      ]);
      if (!isRecord(publicationPayload) || !Array.isArray(publicationPayload.publications) || !publicationPayload.publications.every(isPublication)) {
        throw new Error("La liste des publications reçue est invalide.");
      }
      if (!isRecord(eventPayload) || !Array.isArray(eventPayload.sources) || !eventPayload.sources.every(isEvent)) {
        throw new Error("La liste des événements reçue est invalide.");
      }
      setPublications(publicationPayload.publications as Publication[]);
      setTotal(typeof publicationPayload.total === "number" ? publicationPayload.total : publicationPayload.publications.length);
      setRefreshedAt(new Date().toISOString());
      setEvents(eventPayload.sources as EventOption[]);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Impossible de charger le calendrier numérique.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const runAction = async (action: () => Promise<void>, message: string) => {
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await action();
      setNotice(message);
      await load();
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : "L’opération n’a pas abouti.");
    } finally {
      setSaving(false);
    }
  };

  const createPublication = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    await runAction(async () => {
      await authenticatedRequest("/api/editorial/publications", {
        method: "POST",
        body: JSON.stringify({
          ...(events.find((item) => item.id === form.eventId)?.kind === "subject" ? { subjectId: form.eventId } : { eventId: form.eventId }),
          platform: form.platform,
          title: form.title,
          body: form.body,
          scheduledAt: form.scheduledAt ? new Date(form.scheduledAt).toISOString() : null,
        }),
      });
      setForm({ eventId: "", platform: "site", title: "", body: "", scheduledAt: "" });
      setFormOpen(false);
    }, "Le brouillon numérique a été créé.");
  };

  const updateStatus = (publication: Publication, status: string) => runAction(async () => {
    const body: Record<string, string> = { publicationId: publication.id, status };
    if (status === "refusee") body.reviewNote = reviewNotes[publication.id] ?? "";
    if (status === "validee") Object.assign(body, { validationChecks: checks[publication.id] ?? [] });
    if (status === "publiee") {
      if (!confirmed[publication.id]) throw new Error("Confirmez que le contenu a effectivement été publié sur la plateforme.");
      body.publishedUrl = publishLinks[publication.id] ?? publication.published_url;
      Object.assign(body, { manualConfirmation: true });
    }
    await authenticatedRequest("/api/editorial/publications", { method: "PATCH", body: JSON.stringify(body) });
  }, `Statut mis à jour : ${label(PUBLICATION_STATUSES, status)}.`);

  const savePublishedUrl = (publication: Publication) => runAction(async () => {
    await authenticatedRequest("/api/editorial/publications", {
      method: "PATCH",
      body: JSON.stringify({ publicationId: publication.id, publishedUrl: publishLinks[publication.id] ?? "" }),
    });
  }, "Le lien de publication a été enregistré.");

  const query = search.trim().toLocaleLowerCase("fr");
  const visible = useMemo(() => publications.filter((publication) =>
    (statusFilter === "all" || publication.status === statusFilter) &&
    (!query || `${publication.title} ${publication.body} ${DIGITAL_PLATFORMS.find((platform) => platform.value === publication.platform)?.label ?? ""}`.toLocaleLowerCase("fr").includes(query)),
  ), [publications, query, statusFilter]);




  return (
    <>
      <PageHeader
        eyebrow="TV+ Digital · Avant, pendant et après l’antenne"
        title="Mon espace digital"
        description="Préparez les contenus par plateforme, soumettez-les à validation humaine et suivez leur programmation et leur publication."
        actions={<button type="button" onClick={() => void load()} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-navy">Actualiser</button>}
      />
      <div className="space-y-6 p-5 sm:p-8">
        {(error || notice) && <div role={error ? "alert" : "status"} className={`rounded-xl border px-4 py-3 text-sm ${error ? "border-red-200 bg-red-50 text-red-800" : "border-emerald-200 bg-emerald-50 text-emerald-800"}`}>{error || notice}</div>}
        <p className="text-xs text-slate-500">{refreshedAt ? `${publications.length} publication(s) affichée(s) sur ${total} dans votre périmètre · Actualisation ${dateTime(refreshedAt)}. Les indicateurs portent sur cette liste (200 maximum).` : "Les indicateurs seront disponibles après chargement."} Les statistiques d’audience externes ne sont pas connectées.</p>
        <DigitalPlanning items={publications} loading={loading} unavailable={!refreshedAt && Boolean(error)} onSelect={(id) => { setStatusFilter("all"); setSearch(""); window.setTimeout(() => document.getElementById(`publication-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 0); }} />

        <section id="studio-digital" className="overflow-hidden rounded-card border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
            <div><h2 className="text-lg font-bold text-navy">Studio et publications</h2><p className="mt-1 text-sm text-slate-500">Brouillons liés à la rédaction, validation humaine et confirmation de publication.</p></div>
            {canDraft && <button type="button" onClick={() => setFormOpen((open) => !open)} className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white">{formOpen ? "Fermer" : "+ Nouveau brouillon"}</button>}
          </div>
          {formOpen && canDraft && <form onSubmit={createPublication} className="grid gap-4 border-b border-slate-100 bg-slate-50/60 p-5 md:grid-cols-2">
            <label className="space-y-1.5 text-sm font-semibold text-slate-700 md:col-span-2">Modèle rédactionnel
              <select value={template} onChange={(event) => { const selected = DIGITAL_TEMPLATES.find(([name]) => name === event.target.value); setTemplate(event.target.value); if (selected) setForm({ ...form, body: selected[1] }); }} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5"><option value="">Texte libre</option>{DIGITAL_TEMPLATES.map(([name]) => <option key={name}>{name}</option>)}</select>
              <span className="block text-xs font-normal text-slate-500">Choisir un modèle remplace le texte du brouillon. Le modèle sert de trame, il ne remplace pas la vérification éditoriale.</span>
            </label>
            <label className="space-y-1.5 text-sm font-semibold text-slate-700">Source éditoriale associée
              <select required value={form.eventId} onChange={(e) => { const source = events.find((item) => item.id === e.target.value); setForm({ ...form, eventId: e.target.value, title: source?.title ?? form.title, body: source?.text ?? form.body }); }} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-normal"><option value="">Sélectionner une source validée…</option>{events.map((item) => <option key={item.id} value={item.id}>{item.kind === "subject" ? "Sujet livré" : "Événement"} · {item.title}</option>)}</select>
            </label>
            <label className="space-y-1.5 text-sm font-semibold text-slate-700">Plateforme
              <select value={form.platform} onChange={(e) => { if (isDigitalValue(DIGITAL_PLATFORMS, e.target.value)) setForm({ ...form, platform: e.target.value }); }} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-normal">{DIGITAL_PLATFORMS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select>
            </label>
            <label className="space-y-1.5 text-sm font-semibold text-slate-700 md:col-span-2">Titre
              <input required maxLength={200} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal" placeholder="Titre adapté à la plateforme" />
            </label>
            <label className="space-y-1.5 text-sm font-semibold text-slate-700 md:col-span-2">Texte / légende
              <textarea rows={5} maxLength={12000} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} className="w-full resize-y rounded-lg border border-slate-300 px-3 py-2.5 font-normal" placeholder="Préparez le texte, la citation ou la légende…" />
            </label>
            <label className="space-y-1.5 text-sm font-semibold text-slate-700">Date de programmation souhaitée
              <input type="datetime-local" value={form.scheduledAt} onChange={(e) => setForm({ ...form, scheduledAt: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal" />
            </label>
            <div className="flex items-end justify-end"><button type="submit" disabled={saving || !events.length} className="rounded-lg bg-navy px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50">Créer le brouillon</button></div>
            {!events.length && <p className="text-xs text-amber-700 md:col-span-2">Aucun événement validé ni sujet livré n’est disponible. Demandez à la rédaction de valider une source éditoriale pour préparer ses déclinaisons digitales.</p>}
          </form>}

          <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row">
            <input aria-label="Rechercher une publication" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Rechercher un titre ou un texte…" className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            <select aria-label="Filtrer les publications" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"><option value="all">Tous les statuts</option>{PUBLICATION_STATUSES.map((status) => <option key={status.value} value={status.value}>{status.label}</option>)}</select>
          </div>
          {loading ? <p className="p-8 text-center text-sm text-slate-500">Chargement des publications…</p> : visible.length === 0 ? <p className="p-8 text-center text-sm text-slate-500">Aucune publication ne correspond à ces critères.</p> : <ul className="divide-y divide-slate-100">{visible.map((publication) => {
            const owner = publication.created_by === userId;
            const canEditPublication = canManage || (hasBusinessRole(roleMetiers, "community_manager") && owner && ["brouillon", "en_preparation", "refusee"].includes(publication.status));
            const nextStatuses = PUBLICATION_STATUSES.filter((status) => DIGITAL_TRANSITIONS[publication.status]?.includes(status.value) && (canManage || (canEditPublication && ["brouillon", "en_preparation", "a_valider"].includes(status.value))));
            return <li id={`publication-${publication.id}`} key={publication.id} className="p-5 sm:p-6">
              <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2"><span className="rounded-full bg-blue-50 px-2.5 py-1 text-[10px] font-semibold text-blue-800">{label(DIGITAL_PLATFORMS, publication.platform)}</span><span className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-semibold text-slate-700">{label(PUBLICATION_STATUSES, publication.status)}</span><span className="text-xs text-slate-400">Prévue · {dateTime(publication.scheduled_at)}</span></div>
                  <h3 className="mt-2 text-lg font-bold text-navy">{publication.title}</h3>
                  {publication.body && <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-600">{publication.body}</p>}
                  {publication.review_note && <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">Note de suivi · {publication.review_note}</p>}
                  {publication.validated_at && <p className="mt-2 text-xs text-blue-700">Validation éditoriale le {dateTime(publication.validated_at)}</p>}
                  {publication.published_at && <p className="mt-2 text-xs text-emerald-700">Publication consignée le {dateTime(publication.published_at)}</p>}
                </div>
                <div className="flex flex-wrap items-center gap-2 xl:max-w-[380px] xl:justify-end">
                  {canEditPublication && ["brouillon", "en_preparation", "refusee", "validee", "programmee"].includes(publication.status) && <button type="button" onClick={() => { setEditing(publication); setEditForm({ title: publication.title, body: publication.body, scheduledAt: publication.scheduled_at ? new Date(new Date(publication.scheduled_at).getTime() - new Date(publication.scheduled_at).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : "" }); }} className="rounded-lg border px-3 py-2 text-xs font-semibold">Modifier</button>}
                  {canManage && publication.status === "a_valider" && <fieldset className="w-full space-y-2 rounded-lg border p-3"><legend className="px-1 text-xs font-bold">Contrôles avant validation</legend>{DIGITAL_CHECKS.map((check) => <label key={check.key} className="flex gap-2 text-xs"><input type="checkbox" checked={(checks[publication.id] ?? []).includes(check.key)} onChange={(event) => setChecks({ ...checks, [publication.id]: event.target.checked ? [...(checks[publication.id] ?? []), check.key] : (checks[publication.id] ?? []).filter((key) => key !== check.key) })} />{check.label}</label>)}<label className="block text-xs">Retour en cas de correction<textarea maxLength={2000} value={reviewNotes[publication.id] ?? ""} onChange={(event) => setReviewNotes({ ...reviewNotes, [publication.id]: event.target.value })} className="mt-1 w-full rounded-lg border p-2" /></label></fieldset>}
                  {canManage && ["validee", "programmee"].includes(publication.status) && <div className="w-full space-y-2 rounded-lg bg-amber-50 p-3"><input aria-label={`Lien de confirmation pour ${publication.title}`} type="url" value={publishLinks[publication.id] ?? publication.published_url} onChange={(event) => setPublishLinks({ ...publishLinks, [publication.id]: event.target.value })} placeholder="https://… lien public obligatoire" className="w-full rounded-lg border p-2 text-xs" /><label className="flex gap-2 text-xs text-amber-900"><input type="checkbox" checked={confirmed[publication.id] ?? false} onChange={(event) => setConfirmed({ ...confirmed, [publication.id]: event.target.checked })} />Je confirme la publication effective sur la plateforme.</label></div>}
                  {canManage && publication.status === "publiee" && <input aria-label={`Lien publié pour ${publication.title}`} value={publishLinks[publication.id] ?? publication.published_url} onChange={(e) => setPublishLinks({ ...publishLinks, [publication.id]: e.target.value })} placeholder="Lien public" className="min-w-48 rounded-lg border border-slate-300 px-3 py-2 text-xs" />}
                  {canManage && publication.status === "publiee" && <button type="button" disabled={saving} onClick={() => void savePublishedUrl(publication)} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-navy">Enregistrer le lien</button>}
                  {canEditPublication && nextStatuses.length > 0 && <select aria-label={`Transition de ${publication.title}`} disabled={saving} value="" onChange={(e) => { if (e.target.value) void updateStatus(publication, e.target.value); }} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"><option value="">Changer le statut…</option>{nextStatuses.map((status) => <option key={status.value} value={status.value}>{label(PUBLICATION_STATUSES, status.value)}</option>)}</select>}
                  {publication.published_url && <a href={publication.published_url} target="_blank" rel="noreferrer" className="rounded-lg bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">Voir en ligne ↗</a>}
                </div>
              </div>
              {editing?.id === publication.id && <form className="mt-4 grid gap-3 rounded-xl bg-slate-50 p-4" onSubmit={(event) => { event.preventDefault(); void runAction(async () => { await authenticatedRequest("/api/editorial/publications", { method: "PATCH", body: JSON.stringify({ publicationId: publication.id, title: editForm.title, body: editForm.body, scheduledAt: editForm.scheduledAt ? new Date(editForm.scheduledAt).toISOString() : null }) }); setEditing(null); }, "Modifications enregistrées. Un texte modifié repasse en validation."); }}><label className="text-sm">Titre<input required maxLength={200} value={editForm.title} onChange={(event) => setEditForm({ ...editForm, title: event.target.value })} className="mt-1 w-full rounded-lg border p-2" /></label><label className="text-sm">Texte<textarea rows={5} maxLength={12000} value={editForm.body} onChange={(event) => setEditForm({ ...editForm, body: event.target.value })} className="mt-1 w-full rounded-lg border p-2" /></label><label className="text-sm">Date souhaitée (heure de votre appareil)<input type="datetime-local" value={editForm.scheduledAt} onChange={(event) => setEditForm({ ...editForm, scheduledAt: event.target.value })} className="ml-2 rounded-lg border p-2" /></label><div className="flex gap-2"><button disabled={saving} className="rounded-lg bg-navy px-4 py-2 text-sm text-white disabled:opacity-50">Enregistrer</button><button type="button" onClick={() => setEditing(null)} className="rounded-lg border px-4 py-2 text-sm">Annuler</button></div></form>}
            </li>;
          })}</ul>}
        </section>
      </div>
    </>
  );
}
