"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { PageHeader } from "@/components/page-header";
import { authenticatedRequest } from "@/lib/api-client";
import { canManageEditorial } from "@/lib/editorial";
import { useTeamStore } from "@/lib/store";

type EventOption = { id: string; title: string; country: string; priority: string; status: string };
type SubjectOption={id:string;title:string;show_name:string};
type PublicationOption={id:string;title:string;platform:string};
type Archive = {
  id: string; event_id: string | null; subject_id: string | null; publication_id: string | null;
  title: string; summary: string; format: string; country: string; people: string[]; topics: string[];
  rights: string; storage_url: string; original_date: string | null;
  event_title: string | null; subject_title: string | null; publication_title: string | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isArchive(value: unknown): value is Archive {
  return isRecord(value) && typeof value.id === "string" &&
    (typeof value.event_id === "string" || value.event_id === null) &&
    (typeof value.subject_id === "string" || value.subject_id === null) &&
    (typeof value.publication_id === "string" || value.publication_id === null) &&
    typeof value.title === "string" && typeof value.summary === "string" &&
    typeof value.format === "string" && typeof value.country === "string" &&
    Array.isArray(value.people) && value.people.every((person) => typeof person === "string") &&
    Array.isArray(value.topics) && value.topics.every((topic) => typeof topic === "string") &&
    typeof value.rights === "string" && typeof value.storage_url === "string" &&
    (typeof value.original_date === "string" || value.original_date === null) &&
    (typeof value.event_title === "string" || value.event_title === null) &&
    (typeof value.subject_title === "string" || value.subject_title === null) &&
    (typeof value.publication_title === "string" || value.publication_title === null);
}

function formatDate(value: string | null) {
  return value ? new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(value)) : "Date inconnue";
}

export function EditorialArchiveWorkspace() {
  const appRole = useTeamStore((state) => state.appRole);
  const roleMetiers = useTeamStore((state) => state.roleMetiers);
  const canManage = canManageEditorial(appRole, roleMetiers);
  const [archives, setArchives] = useState<Archive[]>([]);
  const [events, setEvents] = useState<EventOption[]>([]);
  const [subjects,setSubjects]=useState<SubjectOption[]>([]),[publications,setPublications]=useState<PublicationOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [draftFilters,setDraftFilters]=useState({q:"",country:"",person:"",topic:"",format:"",from:"",to:""});
  const [filters,setFilters]=useState(draftFilters),[page,setPage]=useState(1),[total,setTotal]=useState<number|null>(null);
  const requestId=useRef(0);
  const filterInput=(key:keyof typeof draftFilters,label:string,type="text")=><label className="space-y-1 text-sm font-semibold text-slate-700">{label}<input type={type} maxLength={key==="person"?180:100} className="w-full rounded-lg border border-slate-300 px-3 py-2 font-normal" value={draftFilters[key]} onChange={e=>setDraftFilters(f=>({...f,[key]:e.target.value}))}/></label>;
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState({
    eventId: "", subjectId:"",publicationId:"",title: "", summary: "", format: "", country: "", people: "", topics: "",
    rights: "", storageUrl: "", originalDate: "",
  });

  const load = useCallback(async () => {
    const token=++requestId.current;
    setLoading(true);
    setError(null);
    try {
      const [archivePayload, governancePayload] = await Promise.all([
        authenticatedRequest("/api/editorial/archives?"+new URLSearchParams({...filters,page:String(page)}).toString()),
        authenticatedRequest("/api/editorial/archive-options"),
      ]);
      if (!isRecord(archivePayload) || !Array.isArray(archivePayload.archives) || !archivePayload.archives.every(isArchive)) {
        throw new Error("Le catalogue des archives reçu est invalide.");
      }
      if (!isRecord(governancePayload) || !Array.isArray(governancePayload.events)) {
        throw new Error("Les événements éditoriaux sont indisponibles.");
      }
      if(token!==requestId.current)return;
      setTotal(typeof archivePayload.total==="number"?archivePayload.total:null);
      setArchives(archivePayload.archives as Archive[]);
      setSubjects(Array.isArray(governancePayload.subjects)?governancePayload.subjects as SubjectOption[]:[]);
      setPublications(Array.isArray(governancePayload.publications)?governancePayload.publications as PublicationOption[]:[]);
      setEvents((governancePayload.events as unknown[]).filter((event): event is EventOption =>
        isRecord(event) && typeof event.id === "string" && typeof event.title === "string" &&
        typeof event.country === "string" && typeof event.priority === "string" && typeof event.status === "string",
      ));
    } catch (loadError) {
      if(token===requestId.current){setArchives([]);setTotal(null);setError(loadError instanceof Error ? loadError.message : "Impossible de charger les archives.");}
    } finally {
      if(token===requestId.current)setLoading(false);
    }
  }, [filters,page]);

  useEffect(() => { void load(); }, [load]);

  const createArchive = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await authenticatedRequest("/api/editorial/archives", {
        method: "POST",
        body: JSON.stringify({
          eventId: form.eventId || null,subjectId:form.subjectId||null,publicationId:form.publicationId||null,
          title: form.title,
          summary: form.summary,
          format: form.format,
          country: form.country,
          people: form.people.split(",").map((entry) => entry.trim()).filter(Boolean),
          topics: form.topics.split(",").map((entry) => entry.trim()).filter(Boolean),
          rights: form.rights,
          storageUrl: form.storageUrl,
          originalDate: form.originalDate || null,
        }),
      });
      setNotice("Les métadonnées ont été ajoutées au catalogue documentaire.");
      setForm({ eventId: "", subjectId:"",publicationId:"",title: "", summary: "", format: "", country: "", people: "", topics: "", rights: "", storageUrl: "", originalDate: "" });
      setFormOpen(false);
      await load();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Impossible d’indexer cette archive.");
    } finally {
      setSaving(false);
    }
  };

  const visible=archives;

  return (
    <>
      <PageHeader
        eyebrow="Documentation · Mémoire du média"
        title="Archives éditoriales"
        description="Retrouvez les contenus indexés par événement, personne, pays, thème, format et droits d’utilisation."
        actions={<button type="button" onClick={() => void load()} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-navy">Actualiser</button>}
      />
      <div className="space-y-6 p-5 sm:p-8">
        {(error || notice) && <div role={error ? "alert" : "status"} className={`rounded-xl border px-4 py-3 text-sm ${error ? "border-red-200 bg-red-50 text-red-800" : "border-emerald-200 bg-emerald-50 text-emerald-800"}`}>{error || notice}</div>}

        <section className="rounded-card border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <form onSubmit={e=>{e.preventDefault();setPage(1);setFilters({...draftFilters})}} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{filterInput("q","Titre, résumé, pays ou format","search")}{filterInput("person","Personne (nom exact)")}{filterInput("topic","Thème (mot-clé exact)")}{filterInput("country","Pays exact")}{filterInput("format","Format exact")}{filterInput("from","Date de début","date")}{filterInput("to","Date de fin","date")}</div>
            <div className="flex flex-wrap gap-2"><button type="submit" disabled={loading} className="rounded-lg bg-navy px-4 py-2 font-semibold text-white">Rechercher</button><button type="button" onClick={()=>{const empty={q:"",country:"",person:"",topic:"",format:"",from:"",to:""};setDraftFilters(empty);setPage(1);setFilters(empty)}} className="rounded-lg border px-4 py-2 text-sm">Réinitialiser</button>{canManage&&<button type="button" onClick={()=>setFormOpen(open=>!open)} className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white">{formOpen?"Fermer":"+ Indexer un contenu"}</button>}</div>
          </form>
          <p className="mt-3 text-xs text-slate-500">Cette version indexe les métadonnées et les liens de stockage; elle ne téléverse pas les fichiers audiovisuels.</p>
        </section>

        {formOpen && canManage && <section className="rounded-card border border-blue-100 bg-white p-5 shadow-sm sm:p-6">
          <div className="mb-4"><h2 className="text-lg font-bold text-navy">Indexer un contenu</h2><p className="mt-1 text-sm text-slate-500">Associez au moins un événement, une séquence ou une publication.</p></div>
          <form onSubmit={createArchive} className="grid gap-4 md:grid-cols-2">
            <label className="space-y-1.5 text-sm font-semibold text-slate-700 md:col-span-2">Événement source
              <select value={form.eventId} onChange={(e) => setForm({ ...form, eventId: e.target.value })} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-normal"><option value="">Sélectionner un événement…</option>{events.map((event) => <option key={event.id} value={event.id}>{event.title}</option>)}</select>
            </label>
            <label className="space-y-1.5 text-sm font-semibold text-slate-700">Séquence de production
              <select value={form.subjectId} onChange={e=>{const s=subjects.find(x=>x.id===e.target.value);setForm(f=>({...f,subjectId:e.target.value,title:f.title||s?.title||""}))}} className="w-full rounded-lg border p-2"><option value="">Aucune</option>{subjects.map(s=><option key={s.id} value={s.id}>{s.show_name} · {s.title}</option>)}</select></label>
            <label className="space-y-1.5 text-sm font-semibold text-slate-700">Publication associée
              <select value={form.publicationId} onChange={e=>setForm(f=>({...f,publicationId:e.target.value}))} className="w-full rounded-lg border p-2"><option value="">Aucune</option>{publications.map(p=><option key={p.id} value={p.id}>{p.platform} · {p.title}</option>)}</select></label>
            <label className="space-y-1.5 text-sm font-semibold text-slate-700 md:col-span-2">Titre de l’archive
              <input required maxLength={240} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal" />
            </label>
            <label className="space-y-1.5 text-sm font-semibold text-slate-700 md:col-span-2">Résumé
              <textarea rows={3} maxLength={4000} value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} className="w-full resize-y rounded-lg border border-slate-300 px-3 py-2.5 font-normal" />
            </label>
            <label className="space-y-1.5 text-sm font-semibold text-slate-700">Format
              <input maxLength={100} value={form.format} onChange={(e) => setForm({ ...form, format: e.target.value })} placeholder="Reportage, interview, vidéo…" className="w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal" />
            </label>
            <label className="space-y-1.5 text-sm font-semibold text-slate-700">Pays
              <input maxLength={100} value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal" />
            </label>
            <label className="space-y-1.5 text-sm font-semibold text-slate-700">Personnes (séparées par des virgules)
              <input value={form.people} onChange={(e) => setForm({ ...form, people: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal" />
            </label>
            <label className="space-y-1.5 text-sm font-semibold text-slate-700">Thèmes / mots-clés
              <input value={form.topics} onChange={(e) => setForm({ ...form, topics: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal" />
            </label>
            <label className="space-y-1.5 text-sm font-semibold text-slate-700">Droits d’utilisation
              <input maxLength={2000} value={form.rights} onChange={(e) => setForm({ ...form, rights: e.target.value })} placeholder="Droits, restrictions ou durée" className="w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal" />
            </label>
            <label className="space-y-1.5 text-sm font-semibold text-slate-700">Lien de stockage
              <input type="url" value={form.storageUrl} onChange={(e) => setForm({ ...form, storageUrl: e.target.value })} placeholder="https://…" className="w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal" />
            </label>
            <label className="space-y-1.5 text-sm font-semibold text-slate-700">Date originale
              <input type="date" value={form.originalDate} onChange={(e) => setForm({ ...form, originalDate: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal" />
            </label>
            <div className="flex justify-end md:col-span-2"><button type="submit" disabled={saving||(!form.eventId&&!form.subjectId&&!form.publicationId)} className="rounded-lg bg-navy px-5 py-2.5 text-sm font-semibold text-white">{saving ? "Indexation…" : "Indexer l’archive"}</button></div>
          </form>
        </section>}

        <section className="overflow-hidden rounded-card border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 px-5 py-4"><h2 className="font-bold text-navy">Catalogue · {total===null?"Nombre indisponible":total+" résultat"+(total===1?"":"s")}</h2></div>
          {loading ? <p className="p-8 text-center text-sm text-slate-500">Recherche dans les archives…</p> : !visible.length ? <p className="p-8 text-center text-sm text-slate-500">Aucune archive trouvée.</p> : <ul className="divide-y divide-slate-100">{visible.map((archive) => <li key={archive.id} className="p-5 sm:p-6">
            <article><div className="flex flex-wrap items-center gap-2"><h3 className="text-lg font-bold text-navy">{archive.title}</h3>{archive.format && <span className="rounded-full bg-blue-50 px-2.5 py-1 text-[10px] font-semibold text-blue-800">{archive.format}</span>}</div>
              <p className="mt-1 text-xs text-slate-500">{archive.event_title ? `Événement : ${archive.event_title} · ` : ""}{archive.subject_title?`Séquence : ${archive.subject_title} · `:""}{archive.publication_title?`Publication : ${archive.publication_title} · `:""}{archive.country || "Pays non précisé"} · {formatDate(archive.original_date)}</p>
              {archive.summary && <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-600">{archive.summary}</p>}
              <div className="mt-3 flex flex-wrap gap-2">{archive.people.map((person) => <span key={person} className="rounded-md bg-slate-100 px-2 py-1 text-xs text-slate-700">{person}</span>)}{archive.topics.map((topic) => <span key={topic} className="rounded-md bg-indigo-50 px-2 py-1 text-xs text-indigo-800">#{topic}</span>)}</div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 text-xs text-slate-500">{archive.rights && <span>Droits · {archive.rights}</span>}{archive.storage_url && <a href={archive.storage_url} target="_blank" rel="noreferrer" className="font-semibold text-accent underline">Ouvrir le média ↗</a>}</div>
            </article>
          </li>)}</ul>}
          <div className="flex items-center justify-between gap-3 border-t p-4"><button type="button" disabled={loading||page<=1} onClick={()=>setPage(p=>p-1)} className="rounded-lg border px-3 py-2 disabled:opacity-40">Précédent</button><span className="text-sm">Page {page}{total!==null?" / "+Math.max(1,Math.ceil(total/50)):""}</span><button type="button" disabled={loading||total===null||page*50>=total} onClick={()=>setPage(p=>p+1)} className="rounded-lg border px-3 py-2 disabled:opacity-40">Suivant</button></div>
        </section>
      </div>
    </>
  );
}
