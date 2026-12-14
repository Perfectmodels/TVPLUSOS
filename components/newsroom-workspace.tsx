"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { PageHeader } from "@/components/page-header";
import { authenticatedRequest } from "@/lib/api-client";
import { CONTENT_KINDS, NEWSROOM_STAGES, dailyMetrics, nextStage, workDay, type NewsroomItem, type NewsroomEvent, type NewsroomProfile } from "@/lib/newsroom";

type Data = { items: NewsroomItem[]; events: NewsroomEvent[]; profiles: NewsroomProfile[];
  conferences: { id: string; title: string }[]; conductors: { id: string; name: string; air_date: string }[]; manager: boolean; userId: string };
const field = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800";
const button = "rounded-lg bg-navy px-4 py-2 text-sm font-semibold text-white disabled:opacity-50";
const stamp = (value: string) => new Intl.DateTimeFormat("fr-FR", { timeZone: "Africa/Lagos", dateStyle: "short", timeStyle: "medium" }).format(new Date(value));
const stageLabel = (value: string) => NEWSROOM_STAGES.find((stage) => stage.value === value)?.label ?? value;

export function NewsroomWorkspace() {
  const [date, setDate] = useState(workDay);
  const [data, setData] = useState<Data | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [channel, setChannel] = useState("all");
  const [kind, setKind] = useState("all");
  const [search, setSearch] = useState("");
  const [form, setForm] = useState({ title: "", kind: "reportage", channel: "antenne" });
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const payload = await authenticatedRequest(`/api/editorial/newsroom?date=${date}`) as Data;
      if (!Array.isArray(payload.items) || !Array.isArray(payload.events) || !Array.isArray(payload.profiles)) throw new Error("Données du suivi invalides.");
      setData(payload);
      setError("");
    } catch (e) { setData(null); setError(e instanceof Error ? e.message : "Chargement impossible."); }
    finally { setLoading(false); }
  }, [date]);
  useEffect(() => { void load(); }, [load]);
  const mutate = async (method: string, body: object) => {
    setBusy(true); setError(""); setNotice("");
    try {
      await authenticatedRequest("/api/editorial/newsroom", { method, body: JSON.stringify(body) });
      setNotice("Enregistrement effectué. Les étapes sont horodatées automatiquement.");
      await load();
      return true;
    } catch (e) { setError(e instanceof Error ? e.message : "Enregistrement impossible."); return false; }
    finally { setBusy(false); }
  };
  const propose = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (await mutate("POST", { ...form, workDate: date })) setForm({ ...form, title: "" });
  };
  const items = data?.items ?? [];
  const visible = items.filter((item) => item.work_date === date && (channel === "all" || item.channel === channel) &&
    (kind === "all" || item.kind === kind) && item.title.toLocaleLowerCase("fr").includes(search.toLocaleLowerCase("fr")));
  const digitalPublished = items.filter((item) => item.channel === "digital" && item.published_at && workDay(new Date(item.published_at)) === date);
  return <>
    <PageHeader eyebrow="TV+ · Organisation du travail" title="Suivi rédaction & digital"
      description="Proposez, affectez et suivez les sujets jusqu’à leur publication. Chaque étape conserve son heure et son responsable."
      actions={<button className={button} onClick={() => void load()} disabled={loading || busy}>Actualiser</button>} />
    <div className="space-y-6 p-5 sm:p-8">
      <div className="flex flex-wrap items-center gap-4 text-sm">
        <label className="flex items-center gap-2 font-semibold">Journée <input type="date" required value={date} onChange={(e) => { if (e.target.value) setDate(e.target.value); }} className={field} /></label>
        <span className="text-slate-500">Horaires : UTC+1 · Africa/Lagos</span>
        <Link className="font-semibold text-blue-700 underline" href="/redaction">Conférences de rédaction</Link>
        <Link className="font-semibold text-blue-700 underline" href="/production/conducteurs">Émissions & conducteurs</Link>
        <Link className="font-semibold text-blue-700 underline" href="/cms">Rédiger un article</Link>
      </div>
      {error && <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}
      {notice && <p role="status" className="rounded-xl bg-emerald-50 p-4 text-sm text-emerald-800">{notice}</p>}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-bold text-navy">Objectifs quotidiens</h2>
        <p className="my-2 text-sm text-slate-600">JRI : au moins 2 propositions de sujets antenne par jour. Présentateur : 1 sujet cabine présenté par jour, confirmé par le chef d’édition. Les deux objectifs s’appliquent en cas de cumul des fonctions.</p>
        {data?.manager && <Link href="/admin" className="text-sm font-semibold text-blue-700 underline">Créer ou gérer les profils et les fonctions métier</Link>}
        {loading ? <p className="mt-4 text-sm" role="status">Chargement…</p> : data && <div className="mt-4 overflow-x-auto"><table className="w-full text-left text-sm">
          <caption className="sr-only">Productivité du {date}</caption>
          <thead><tr className="border-b text-slate-500"><th className="p-2">Profil</th><th className="p-2">Propositions JRI</th><th className="p-2">Cabines présentées</th><th className="p-2">Sujets affectés ce jour</th><th className="p-2">Publications ce jour</th></tr></thead>
          <tbody>{data.profiles.map((profile) => {
            const metrics = dailyMetrics(profile, items, date);
            return <tr key={profile.id} className="border-b border-slate-100"><th className="p-2 font-semibold">{profile.nom}</th>
              <td className={`p-2 ${metrics.jri && metrics.proposed < 2 ? "text-amber-700" : "text-emerald-700"}`}>{metrics.jri ? `${metrics.proposed} / 2 · ${metrics.proposed >= 2 ? "Atteint" : "À compléter"}` : "—"}</td>
              <td className={`p-2 ${metrics.presenter && metrics.cabin < 1 ? "text-amber-700" : "text-emerald-700"}`}>{metrics.presenter ? `${metrics.cabin} / 1 · ${metrics.cabin >= 1 ? "Atteint" : "À compléter"}` : "—"}</td>
              <td className="p-2">{metrics.assigned}</td><td className="p-2">{metrics.published}</td></tr>;
          })}</tbody>
        </table></div>}
        {!data?.manager && data && <p className="mt-2 text-xs text-slate-500">Votre suivi présente vos propositions et les sujets qui vous sont affectés. Le chef d’édition dispose de la vue d’ensemble.</p>}
      </section>
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-bold text-navy">Publications digitales du jour</h2>
        <p className="mt-1 text-sm text-slate-500">Comptage à la date de publication définitive, indépendamment de la journée de planification. Les saisies de ce registre sont distinctes du calendrier numérique et du CMS.</p>
        <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">{CONTENT_KINDS.filter((entry) => entry.value !== "cabine").map((entry) => <div key={entry.value} className="rounded-lg bg-slate-50 p-3"><p className="text-xs text-slate-600">{entry.label}</p><p className="mt-1 text-xl font-bold text-navy">{data ? digitalPublished.filter((item) => item.kind === entry.value).length : "—"}</p></div>)}</div>
        {!!digitalPublished.length && <ul className="mt-4 space-y-2 text-sm">{digitalPublished.map((item) => <li key={item.id}><span className="font-semibold">{item.title}</span> · {item.published_at && stamp(item.published_at)} {item.published_url && <a href={item.published_url} target="_blank" rel="noreferrer" className="text-blue-700 underline">Voir la publication</a>}</li>)}</ul>}
      </section>
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-bold text-navy">Proposer un contenu</h2>
        <p className="mt-1 text-sm text-slate-500">La proposition est enregistrée en votre nom à l’heure actuelle. L’affectation est décidée par le chef d’édition, avec rattachement possible à une conférence et une émission.</p>
        <form onSubmit={propose} className="mt-4 grid gap-4 md:grid-cols-4">
          <label className="space-y-1 text-sm md:col-span-2">Titre<input required maxLength={200} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className={field} /></label>
          <label className="space-y-1 text-sm">Type<select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value, channel: e.target.value === "cabine" ? "antenne" : form.channel })} className={field}>{CONTENT_KINDS.map((entry) => <option key={entry.value} value={entry.value}>{entry.label}</option>)}</select></label>
          <label className="space-y-1 text-sm">Destination<select value={form.channel} disabled={form.kind === "cabine"} onChange={(e) => setForm({ ...form, channel: e.target.value })} className={field}><option value="antenne">Antenne</option><option value="digital">Digital</option></select></label>
          <button className={button} disabled={busy || loading || !data}>Enregistrer la proposition</button>
        </form>
      </section>
      <section className="space-y-4">
        <h2 className="text-lg font-bold text-navy">Sujets planifiés le {date}</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <input aria-label="Rechercher un sujet" placeholder="Rechercher un titre…" value={search} onChange={(e) => setSearch(e.target.value)} className={field} />
          <select aria-label="Destination" value={channel} onChange={(e) => setChannel(e.target.value)} className={field}><option value="all">Toutes les destinations</option><option value="antenne">Antenne</option><option value="digital">Digital</option></select>
          <select aria-label="Type de contenu" value={kind} onChange={(e) => setKind(e.target.value)} className={field}><option value="all">Tous les types</option>{CONTENT_KINDS.map((entry) => <option key={entry.value} value={entry.value}>{entry.label}</option>)}</select>
        </div>
        {!loading && data && !visible.length && <p className="text-sm text-slate-500">Aucun sujet pour ces critères.</p>}
        {data && visible.map((item) => <SubjectCard key={`${item.id}-${item.version}`} item={item} data={data} busy={busy} mutate={mutate} />)}
      </section>
    </div>
  </>;
}

function SubjectCard({ item, data, busy, mutate }: { item: NewsroomItem; data: Data; busy: boolean; mutate: (method: string, body: object) => Promise<boolean> }) {
  const [assignedTo, setAssignedTo] = useState("");
  const [conferenceId, setConferenceId] = useState("");
  const [conductorId, setConductorId] = useState("");
  const [url, setUrl] = useState(item.published_url);
  const events = data.events.filter((event) => event.item_id === item.id);
  const next = nextStage(item);
  const canEdit = data.manager || item.assigned_to === data.userId;
  const patch = (body: object) => mutate("PATCH", { id: item.id, version: item.version, ...body });
  const assignee = data.profiles.find((profile) => profile.id === item.assigned_to);
  return <article className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase text-slate-500">{item.channel} · {CONTENT_KINDS.find((entry) => entry.value === item.kind)?.label}</p><h3 className="mt-1 text-lg font-bold text-navy">{item.title}</h3><p className="mt-1 text-sm text-slate-500">Responsable : {assignee?.nom ?? "À affecter"} · Proposition : {stamp(item.proposed_at)}</p>
      {item.conference_id && <p className="text-xs text-slate-500">Conférence : {data.conferences.find((entry) => entry.id === item.conference_id)?.title ?? "Associée"}</p>}
      {item.conductor_id && <p className="text-xs text-slate-500">Émission : {data.conductors.find((entry) => entry.id === item.conductor_id)?.name ?? "Associée"}</p>}
    </div><span className="rounded-full bg-blue-50 px-3 py-1 text-sm font-semibold text-blue-800">{item.decision_status==="idee"?"Idée conservée":stageLabel(item.stage)}</span></div>
    {item.proposal_angle&&<p className="text-sm text-slate-600">Angle : {item.proposal_angle}</p>}
    {item.proposal_examples&&<p className="text-sm text-slate-600">Exemples : {item.proposal_examples}</p>}
    {data.manager && item.stage === "propose" && <form className="grid gap-3 sm:grid-cols-2" onSubmit={(event) => { event.preventDefault(); void patch({ action: "assign", assignedTo, conferenceId, conductorId }); }}>
      <label className="space-y-1 text-sm">Responsable<select required value={assignedTo} onChange={(e) => setAssignedTo(e.target.value)} className={field}><option value="">Choisir un profil…</option>{data.profiles.map((profile) => <option key={profile.id} value={profile.id}>{profile.nom}</option>)}</select></label>
      <label className="space-y-1 text-sm">Conférence<select value={conferenceId} onChange={(e) => setConferenceId(e.target.value)} className={field}><option value="">Sans conférence</option>{data.conferences.map((entry) => <option key={entry.id} value={entry.id}>{entry.title}</option>)}</select></label>
      <label className="space-y-1 text-sm">Émission / conducteur<select value={conductorId} onChange={(e) => setConductorId(e.target.value)} className={field}><option value="">Sans émission</option>{data.conductors.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}</select></label>
      <div className="self-end"><button className={button} disabled={busy}>{item.decision_status==="idee"?"Réactiver et affecter":"Valider et affecter"}</button></div>
    </form>}
    <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">{events.map((event, index) => <li key={event.id} className="rounded-lg bg-slate-50 p-3 text-xs"><p className="font-semibold text-navy">{stageLabel(event.stage)}</p><p className="mt-1 text-slate-600">{stamp(event.occurred_at)}</p><p className="text-slate-500">{data.profiles.find((profile) => profile.id === event.actor_id)?.nom ?? "Équipe éditoriale"}</p>{index > 0 && <p className="mt-1 text-slate-500">{Math.max(0, Math.round((Date.parse(event.occurred_at) - Date.parse(events[index - 1].occurred_at)) / 60000))} min depuis l’étape précédente</p>}</li>)}</ol>
    {canEdit && next && item.stage !== "propose" && <button className={button} disabled={busy || (next === "publie" && !data.manager)} onClick={() => void patch({ action: "advance" })}>{next === "publie" ? item.kind === "cabine" ? "Confirmer : cabine présentée" : "Confirmer : publié" : stageLabel(next)}</button>}
    {next === "publie" && !data.manager && <p className="text-xs text-slate-500">La confirmation finale est réservée au chef d’édition.</p>}
    {canEdit && <form className="flex flex-wrap items-end gap-3" onSubmit={(event) => { event.preventDefault(); void patch({ action: "link", publishedUrl: url }); }}><label className="min-w-0 flex-1 space-y-1 text-sm">Lien de publication (facultatif)<input type="url" maxLength={2000} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" className={field} /></label><button className={button} disabled={busy}>Enregistrer le lien</button></form>}
    {item.published_url && <a href={item.published_url} target="_blank" rel="noreferrer" className="inline-block text-sm text-blue-700 underline">Ouvrir le contenu publié</a>}
  </article>;
}
