"use client";
import {SpeakerPicker} from "./speaker-picker";
import {AssignmentPicker} from "./assignment-picker";
import {SequenceDialog} from "./sequence-dialog";

import { at,category,cleanTitle,isKind,kinds,readKind,storedTitle,type Kind } from "@/lib/rundown";
import { BroadcastBoard } from "./broadcast-board";
import Link from "next/link";
import studioCss from "./antenna-studio.module.css";
import { PresenterDesk } from "./presenter-desk";
import { useNewsroomRealtime } from "@/lib/use-newsroom-realtime";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { KpiCard } from "@/components/kpi-card";
import { PageHeader } from "@/components/page-header";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { authenticatedRequest } from "@/lib/api-client";
import { findShow, plannedSeconds } from "@/lib/show-catalog";
import { ShowPicker } from "./show-picker";
import { ConductorCreator, type EditionDraft } from "./conductor-creator";
import {
  isSubjectType,
  isSubjectWorkflow,
  SUBJECT_WORKFLOW,
  canControlLive,
  type SubjectType,
  type SubjectWorkflow,
} from "@/lib/production";
import { useTeamStore } from "@/lib/store";
import { hasBusinessRole } from "@/lib/types";

type Conductor = {
  presenter_name:string;opening_text:string;closing_text:string;workflow_state:string;show_id:string|null;
  id: string;
  name: string;
  air_date: string;
  created_at: string;
  updated_at: string;
};

type Journalist = { id: string; nom: string };
type EditorialEventOption = {
  id: string;
  title: string;
  status: string;
  priority: string;
  updated_at: string;
};

type Subject = {
  id: string;
  conductor_id: string;
  block_id?:string|null;
  block_title?:string;
  title: string;
  angle: string;
  show_name: string;
  subject_type: SubjectType;
  jri_id: string | null;
  jri_name: string | null;
  responsible_member_id?:string|null;
  responsible_name?:string;
  booked_speaker_ids?:string[];
  editorial_event_id: string | null;
  editorial_event_title: string | null;
  workflow_state: SubjectWorkflow;
  delivered_at: string | null;
  broadcast_at: string | null;
  duration_seconds: number;
  guest_names: string[];
  script: string;
  studio_notes: string;
  camera_source: string;
  presenter_ready: boolean;
  position: number;
  live_state: "en_attente" | "pret" | "antenne" | "termine" | "saute";
  actual_started_at: string | null;
  actual_ended_at: string | null;
  actual_duration_seconds: number | null;
  created_at: string;
  updated_at: string;
};

type SubjectForm = {
  blockId?:string|null;
  blockTitle?:string;
  title: string;
  angle: string;
  showName: string;
  subjectType: Kind;
  editorialEventId: string;
  jriId: string;
  responsibleMemberId:string;
  speakerIds:string[];
  durationSeconds: string;
  guestNames: string;
  script: string;
  studioNotes: string;
  cameraSource: string;
};

type LiveEvent = {
  id: string;
  subject_id: string;
  action: string;
  from_state: string;
  to_state: string;
  occurred_at: string;
  actual_duration_seconds: number | null;
  note: string;
  actor_name: string | null;
};

type WorkspaceMode = "writing" | "timeline" | "presenter";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isConductor(value: unknown): value is Conductor {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.name === "string" &&
    typeof value.air_date === "string" &&
    typeof value.created_at === "string" &&
    typeof value.updated_at === "string"
  );
}

function isJournalistRecord(value: unknown): value is Journalist {
  return isRecord(value) && typeof value.id === "string" && typeof value.nom === "string";
}

function isEditorialEvent(value: unknown): value is EditorialEventOption {
  return isRecord(value) && typeof value.id === "string" && typeof value.title === "string" &&
    typeof value.status === "string" && typeof value.priority === "string" &&
    typeof value.updated_at === "string";
}

function isSubject(value: unknown): value is Subject {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.conductor_id === "string" &&
    typeof value.title === "string" &&
    typeof value.angle === "string" &&
    typeof value.show_name === "string" &&
    isSubjectType(value.subject_type) &&
    (typeof value.jri_id === "string" || value.jri_id === null) &&
    (typeof value.jri_name === "string" || value.jri_name === null) &&
    (typeof value.editorial_event_id === "string" || value.editorial_event_id === null) &&
    (typeof value.editorial_event_title === "string" || value.editorial_event_title === null) &&
    isSubjectWorkflow(value.workflow_state) &&
    (typeof value.delivered_at === "string" || value.delivered_at === null) &&
    (typeof value.broadcast_at === "string" || value.broadcast_at === null) &&
    typeof value.duration_seconds === "number" &&
    Array.isArray(value.guest_names) &&
    value.guest_names.every((guest) => typeof guest === "string") &&
    typeof value.script === "string" &&
    typeof value.studio_notes === "string" &&
    typeof value.camera_source === "string" &&
    typeof value.presenter_ready === "boolean" &&
    typeof value.position === "number" &&
    ["en_attente", "pret", "antenne", "termine", "saute"].includes(value.live_state as string) &&
    (typeof value.actual_started_at === "string" || value.actual_started_at === null) &&
    (typeof value.actual_ended_at === "string" || value.actual_ended_at === null) &&
    (typeof value.actual_duration_seconds === "number" || value.actual_duration_seconds === null) &&
    typeof value.created_at === "string" &&
    typeof value.updated_at === "string"
  );
}

function isLiveEvent(value: unknown): value is LiveEvent {
  return isRecord(value) && typeof value.id === "string" && typeof value.subject_id === "string" &&
    typeof value.action === "string" && typeof value.from_state === "string" && typeof value.to_state === "string" &&
    typeof value.occurred_at === "string" &&
    (typeof value.actual_duration_seconds === "number" || value.actual_duration_seconds === null) &&
    typeof value.note === "string" && (typeof value.actor_name === "string" || value.actor_name === null);
}

function emptySubject(): SubjectForm {
  return {
    title: "",
    angle: "",
    showName: "",
    subjectType: "Reportage",
    editorialEventId: "",
    jriId: "",
    responsibleMemberId:"",speakerIds:[],
    durationSeconds: "180",
    guestNames: "",
    script: "",
    studioNotes: "",
    cameraSource: "",
  };
}

function formatTime(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function formatDateTime(value: string | null) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("fr-FR", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(value));
}

function toLocalDateTime(value: string | null) {
  if (!value) return "";
  const date = new Date(value);
  const pad = (part: number) => String(part).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

const workflowButtonStyle = (active: boolean) =>
  `min-w-20 rounded-lg px-2 py-2 text-[10px] font-semibold leading-tight transition ${
    active
      ? "bg-navy text-white shadow-sm"
      : "border border-slate-200 bg-white text-slate-500 hover:border-blue-300 hover:text-navy"
  }`;

export function ConductorWorkspace({ mode, studioId }: { mode: WorkspaceMode; studioId?:string }) {
  const appRole = useTeamStore((state) => state.appRole);
  const roleMetiers = useTeamStore((state) => state.roleMetiers);
  const canEdit =
    appRole === "admin" ||
    hasBusinessRole(roleMetiers, "directeur_information") ||
    hasBusinessRole(roleMetiers, "redacteur_en_chef") ||
    hasBusinessRole(roleMetiers, "chef_edition");
  const isJournalist = hasBusinessRole(roleMetiers, "journaliste") && appRole !== "admin";
  const isRealisator = hasBusinessRole(roleMetiers, "realisateur") && appRole !== "admin";
  const isLiveController = canControlLive(appRole, roleMetiers);
  const [conductors, setConductors] = useState<Conductor[]>([]);
  const [journalists, setJournalists] = useState<Journalist[]>([]);
  const [editorialEvents, setEditorialEvents] = useState<EditorialEventOption[]>([]);
  const [selectedId, setSelectedId] = useState(studioId??"");
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [liveEvents, setLiveEvents] = useState<LiveEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [archives,setArchives]=useState<Conductor[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [form, setForm] = useState<SubjectForm>(emptySubject);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const initialForm=useRef("");
  function dismissForm(){if(saving)return;if(initialForm.current!==JSON.stringify(form)&&!window.confirm("Abandonner les modifications de cette séquence ?"))return;setFormOpen(false);}
  useEffect(()=>{if(formOpen)initialForm.current=JSON.stringify(form);/* capture only at opening */
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[formOpen]);
  const [subjectToArchive, setSubjectToArchive] = useState<Subject | null>(null);
  const selectedConductor = conductors.find((conductor) => conductor.id === selectedId) ?? null;

  const loadConductors = useCallback(async () => {
    setError(null);
    try {
      const payload = await authenticatedRequest("/api/production/conductors");
      if (!isRecord(payload) || !Array.isArray(payload.conductors) || !payload.conductors.every(isConductor)) {
        throw new Error("La liste des conducteurs reçue est invalide.");
      }
      const list = payload.conductors as Conductor[];
      setConductors(list);
      setSelectedId((current) => { const requested = new URLSearchParams(window.location.search).get("edition"); return studioId??(current && list.some(c=>c.id===current) ? current : list.find(c=>c.id===requested)?.id || list[0]?.id || ""); });
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Impossible de charger les conducteurs.");
    } finally {
      setLoading(false);
    }
  }, [studioId]);

  const loadJournalists = useCallback(async () => {
    if (mode !== "writing") return;
    try {
      const payload = await authenticatedRequest("/api/production/journalists");
      if (!isRecord(payload) || !Array.isArray(payload.journalists) || !payload.journalists.every(isJournalistRecord)) {
        throw new Error("La liste des JRI reçue est invalide.");
      }
      setJournalists(payload.journalists as Journalist[]);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Impossible de charger les JRI.");
    }
  }, [mode]);

  const loadEditorialEvents = useCallback(async () => {
    if (mode === "presenter") return;
    try {
      const payload = await authenticatedRequest("/api/editorial/events");
      if (!isRecord(payload) || !Array.isArray(payload.events) || !payload.events.every(isEditorialEvent)) {
        throw new Error("La liste des événements éditoriaux reçue est invalide.");
      }
      setEditorialEvents(payload.events as EditorialEventOption[]);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Impossible de charger les événements éditoriaux.");
    }
  }, [mode]);

  const loadDetail = useCallback(async (id: string) => {
    if (!id) {
      setSubjects([]);
      setLiveEvents([]);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const payload = await authenticatedRequest(
        `/api/production/conductors/${encodeURIComponent(id)}`,
      );
      if (
        !isRecord(payload) ||
        !isConductor(payload.conductor) ||
        !Array.isArray(payload.subjects) ||
        !payload.subjects.every(isSubject) ||
        !Array.isArray(payload.liveEvents) ||
        !payload.liveEvents.every(isLiveEvent)
      ) {
        throw new Error("Le conducteur reçu est invalide.");
      }
      if(studioId){const header=payload.conductor as Conductor;setConductors(old=>old.some(c=>c.id===header.id)?old:[header,...old]);}
      const fresh=payload.conductor as Conductor;
      setConductors(list=>list.map(c=>c.id===fresh.id?fresh:c));
      setSubjects(payload.subjects as Subject[]);
      setLiveEvents(payload.liveEvents as LiveEvent[]);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Impossible de charger ce conducteur.");
    } finally {
      setLoading(false);
    }
  }, [studioId]);

  useEffect(() => {
    void loadConductors();
    void loadJournalists();
    void loadEditorialEvents();
  }, [loadConductors, loadJournalists, loadEditorialEvents]);

  useEffect(() => {
    void loadDetail(selectedId);
  }, [loadDetail, selectedId]);
  useNewsroomRealtime(()=>{if(studioId&&selectedId&&!saving)void loadDetail(selectedId)},["production_subjects","production_conductors"]);

  const createConductor = async (draft: EditionDraft) => {
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const payload = await authenticatedRequest("/api/production/conductors", {
        method: "POST",
        body: JSON.stringify(draft),
      });
      if (!isRecord(payload) || !isConductor(payload.conductor)) {
        throw new Error("Le serveur n’a pas confirmé le conducteur.");
      }
      if(payload.existing){
        const existing=payload.conductor;
        setConductors(old=>[existing,...old.filter(c=>c.id!==existing.id)]);
        setSelectedId(existing.id);setNotice("Édition déjà créée. Le brouillon n’a pas été ajouté.");return false;
      }
      setConductors((current) => [payload.conductor as Conductor, ...current]);
      setSelectedId((payload.conductor as Conductor).id);
      setFormOpen(false);
      setSubjects([]);
      setNotice("Conducteur créé · "+draft.name+" · "+draft.sequences.length+" séquence(s)");
      return true;
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Impossible de créer le conducteur.");
      return false;
    } finally {
      setSaving(false);
    }
  };

  const saveSubject = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedId||saving) return;
    if(!form.title.trim()||!Number.isInteger(Number(form.durationSeconds))||Number(form.durationSeconds)<1||Number(form.durationSeconds)>86400){setError("Renseignez un titre et une durée valide.");return;}
    if(form.subjectType==="Reportage"&&!form.responsibleMemberId){setError("Sélectionnez le journaliste responsable.");return;}
    if(form.subjectType==="Débat"&&(form.speakerIds.length<2||form.speakerIds.length>4)){setError("Sélectionnez deux à quatre intervenants.");return;}
    setSaving(true);
    setError(null);
    setNotice(null);
    const payload = {
      title: storedTitle(form.subjectType,form.title),
      blockId:form.blockId??null,blockTitle:form.blockTitle??"",
      angle: form.angle,
      showName: studioId?(selectedConductor?.name.split(" · ")[0]??form.showName):form.showName,
      subjectType: category(form.subjectType),
      editorialEventId: form.editorialEventId || null,
      jriId: form.jriId || null,
      responsibleMemberId:form.responsibleMemberId||null,
      speakerIds:form.subjectType==="Débat"?form.speakerIds:[],
      durationSeconds: Number(form.durationSeconds),
      guestNames: form.guestNames.split(",").map((name) => name.trim()).filter(Boolean),
      script: form.script,
      studioNotes: form.studioNotes,
      cameraSource: form.cameraSource,
    };
    try {
      const response = await authenticatedRequest(
        editingId
          ? `/api/production/subjects/${encodeURIComponent(editingId)}`
          : `/api/production/conductors/${encodeURIComponent(selectedId)}/subjects`,
        {
          method: editingId ? "PATCH" : "POST",
          body: JSON.stringify(payload),
        },
      );
      const subject = isRecord(response) ? response.subject : null;
      if (!isSubject(subject)) throw new Error("Le serveur n’a pas confirmé le sujet.");
      setSubjects((current) =>
        editingId
          ? current.map((item) => (item.id === subject.id ? subject : item))
          : [...current, subject].sort((a, b) => a.position - b.position),
      );
      setFormOpen(false);
      setEditingId(null);
      setForm(emptySubject());
      setNotice(editingId ? "Le sujet a été modifié." : "Le sujet a été ajouté au conducteur.");
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Impossible d’enregistrer le sujet.");
    } finally {
      setSaving(false);
    }
  };

  const patchSubject = async (id: string, changes: Record<string, unknown>) => {
    setError(null);
    setNotice(null);
    try {
      const payload = await authenticatedRequest(`/api/production/subjects/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: JSON.stringify(changes),
      });
      const subject = isRecord(payload) ? payload.subject : null;
      if (!isSubject(subject)) throw new Error("Le serveur n’a pas confirmé la modification.");
      setSubjects((current) =>
        current.map((item) => (item.id === subject.id ? subject : item)).sort((a, b) => a.position - b.position),
      );
      return subject;
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Impossible de modifier le sujet.");
      return null;
    }
  };

  const controlLive = async (
    subject: Subject,
    action: "pret" | "demarrer" | "terminer" | "sauter" | "reinitialiser",
  ) => {
    if (!selectedId) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await authenticatedRequest("/api/production/live", {
        method: "POST",
        body: JSON.stringify({ conductorId: selectedId, subjectId: subject.id, action }),
      });
      await loadDetail(selectedId);
      const messages = {
        pret: "Séquence marquée prête.",
        demarrer: "Séquence prise à l’antenne.",
        terminer: "Séquence terminée.",
        sauter: "Séquence sautée.",
        reinitialiser: "État de la séquence réinitialisé.",
      } as const;
      setNotice(messages[action]);
    } catch (liveError) {
      setError(liveError instanceof Error ? liveError.message : "Impossible de mettre à jour le direct.");
    } finally {
      setSaving(false);
    }
  };

  const archiveSubject = async (subject: Subject) => {
    setSaving(true);
    try {
      await authenticatedRequest(`/api/production/subjects/${encodeURIComponent(subject.id)}`, {
        method: "DELETE",
      });
      setSubjects((current) => current.filter((item) => item.id !== subject.id));
      setNotice("Le sujet a été archivé.");
      setSubjectToArchive(null);
    } catch (archiveError) {
      setError(archiveError instanceof Error ? archiveError.message : "Impossible d’archiver le sujet.");
    } finally {
      setSaving(false);
    }
  };

  async function changeEdition(action:string, fields:Record<string,unknown>={},item=selectedConductor){
    if(!item||saving)return;
    setSaving(true);setError(null);setNotice(null);
    try{
      if(action==="archives"){
        const res=await authenticatedRequest("/api/production/conductors?archives=1");
        if(!isRecord(res)||!Array.isArray(res.conductors)||!res.conductors.every(isConductor))throw Error("Archives indisponibles");
        setArchives(res.conductors);if(!res.conductors.length)setNotice("Aucune édition archivée.");return;
      }
      const result=await authenticatedRequest("/api/production/conductors/"+item.id+"/edition",{method:"POST",body:JSON.stringify({action,version:item.updated_at,...fields})});
      if(action==="order"){await loadDetail(item.id);setNotice("Ordre des séquences enregistré.");return;}
      if(!isRecord(result)||!isConductor(result.conductor))throw Error("Modification non confirmée");
      const updated=result.conductor;
      setArchives(a=>a.filter(x=>x.id!==updated.id));setFormOpen(false);
      if(action==="archive"){setSubjects([]);await loadConductors();}
      else {setConductors(old=>[updated,...old.filter(x=>x.id!==updated.id)]);setSelectedId(updated.id);}
      setNotice(result.existing?"Édition existante ouverte sans modification.":action==="copy"?"Copie indépendante créée.":"Édition mise à jour.");
    }catch(e){setError(e instanceof Error?e.message:"Modification impossible");}
    finally{setSaving(false);}
  }
  const moveSubject = async (subject: Subject, direction: -1 | 1) => {
    const ordered = [...subjects].sort((a, b) => a.position - b.position);
    const index = ordered.findIndex((entry) => entry.id === subject.id);
    const target = ordered[index + direction];
    if (!target) return;
    ordered[index]=target;ordered[index+direction]=subject;
    await changeEdition("order",{ids:ordered.map(x=>x.id)});
  };

  const openNewSubject = (inBlock?:Subject) => {
    setEditingId(null);
    const title=selectedConductor?.name??"";
    setForm({...emptySubject(),blockId:inBlock?.block_id??null,blockTitle:inBlock?.block_title??"",showName:findShow(title)?.name??(plannedSeconds(title)?title.split(" · ")[0]:"")});
    setFormOpen(true);
    setError(null);
    setNotice(null);
  };

  const openEditSubject = (subject: Subject) => {
    setEditingId(subject.id);
    setForm({
      title: cleanTitle(subject.title,subject.subject_type),
      blockId:subject.block_id??null,blockTitle:subject.block_title??"",
      angle: subject.angle,
      showName: subject.show_name,
      subjectType: readKind(subject.title,subject.subject_type),
      editorialEventId: subject.editorial_event_id ?? "",
      jriId: subject.jri_id ?? "",
      responsibleMemberId:subject.responsible_member_id??"",speakerIds:subject.booked_speaker_ids??[],
      durationSeconds: String(subject.duration_seconds),
      guestNames: subject.guest_names.join(", "),
      script: subject.script,
      studioNotes: subject.studio_notes,
      cameraSource: subject.camera_source,
    });
    setFormOpen(true);
    setError(null);
    setNotice(null);
  };

  const totalDuration = useMemo(
    () => subjects.reduce((total, subject) => total + subject.duration_seconds, 0),
    [subjects],
  );

  const title =
    mode === "writing"
      ? "Studio de rédaction"
      : mode === "timeline"
        ? "Timeline Chef d’Édition"
        : "Conducteur Présentateur";

  return (
    <>
      {studioId?<header className="aos-studio-head"><div><small>TV+ AOS · STUDIO</small><h1>{selectedConductor?.name.split(" · ")[0]??"Édition"}</h1><p>{selectedConductor?.air_date} · {selectedConductor?.name.split(" · ").slice(1).join(" · ")}</p></div><div className="aos-studio-actions"><Link href="/production/conducteurs">Toutes les éditions</Link><button type="button" onClick={()=>openNewSubject()} disabled={!canEdit||saving||!selectedConductor||subjects.some(s=>s.live_state==="antenne")}>+ Séquence</button><Link className="aos-studio-live" href={"/production/regie?edition="+encodeURIComponent(studioId)}>Ouvrir la régie →</Link></div></header>:<PageHeader
        eyebrow={mode === "presenter" ? "Espace antenne" : "Production éditoriale"}
        title={title}
        description={
          mode === "writing"
            ? "Un conducteur par émission et par date, avec suivi des sujets jusqu’à la diffusion."
            : mode === "timeline"
              ? "Ordonnez les séquences du plateau, leurs durées, invités et JRI."
              : "Scripts, timing à l’antenne et préparation des intervenants."
        }
        actions={
          mode === "writing" && canEdit && selectedId ? (
            <button
              type="button"
              onClick={()=>openNewSubject()}
              className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white hover:bg-navy-3"
            >
              + Ajouter une séquence
            </button>
          ) : null
        }
      />}

      <div className="space-y-6 p-5 md:p-8">
        {(error || notice) && (
          <div
            role={error ? "alert" : "status"}
            className={`rounded-xl border px-4 py-3 text-sm ${
              error
                ? "border-red-200 bg-red-50 text-red-800"
                : "border-emerald-200 bg-emerald-50 text-emerald-800"
            }`}
          >
            {error || notice}
          </div>
        )}

        <section className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4">
          {!studioId&&<div className="flex flex-col gap-3 rounded-card border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-end">
            <label className="min-w-0 flex-1 space-y-1.5 text-sm font-semibold text-slate-700">
              Conducteur · Nom + date
              <select
                value={selectedId}
                disabled={saving} onChange={(event) => {setFormOpen(false);setSubjects([]);setSelectedId(event.target.value)}}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-normal"
              >
                {conductors.length === 0 && <option value="">Aucun conducteur</option>}
                {conductors.map((conductor) => (
                  <option key={conductor.id} value={conductor.id}>
                    {conductor.name} ·{" "}
                    {new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium" }).format(
                      new Date(`${conductor.air_date}T12:00:00`),
                    )}
                  </option>
                ))}
              </select>
            </label>
            {selectedConductor && (
              <div className="text-sm text-slate-600">
                <span className="font-semibold text-navy">{subjects.length}</span> sujets ·{" "}
                <span className="font-semibold text-navy">{formatTime(totalDuration)}</span> durée cumulée
              </div>
            )}
          </div>}

          {mode==="writing"&&canEdit&&!studioId&&<div className="flex flex-wrap items-center gap-3 text-sm">
            <button className="aos-chip" disabled={saving||!selectedConductor&&!archives.length&&conductors.length>0} onClick={()=>void changeEdition("archives",{},selectedConductor??({id:""} as Conductor))}>Archives</button>
            {archives.map(a=><button key={a.id} disabled={saving} className="aos-chip" onClick={()=>void changeEdition("restore",{},a)}>Restaurer · {a.name} · {a.air_date}</button>)}
            <datalist id="tv-presenters">{Array.from(new Set(conductors.map(a=>a.presenter_name).filter(Boolean))).map(n=><option key={n} value={n}/>)}</datalist>
          </div>}
          {selectedConductor&&<EditionPanel key={selectedConductor.id+selectedConductor.updated_at} item={selectedConductor} edit={mode==="writing"&&canEdit} studio={!!studioId} busy={saving} change={changeEdition}/>}
          {!studioId&&mode==="writing" && canEdit && <details className="rounded-xl border bg-white p-4" open={!conductors.length}><summary className="cursor-pointer font-bold text-blue-800">+ Nouveau conducteur d’émission</summary><ConductorCreator saving={saving} conductors={conductors} create={createConductor}
            open={id=>{setSelectedId(id);setNotice("Conducteur sélectionné.");}}/></details>}
          {!studioId&&selectedConductor && subjects.some(s=>s.block_id)&&<div className="rounded-xl border bg-white p-4"><h3 className="font-bold text-navy">Blocs de l’édition</h3><div className="mt-2 flex flex-wrap gap-2">{Array.from(new Map(subjects.filter(s=>s.block_id).map(s=>[s.block_id!,s.block_title??"Bloc"]))).map(([id,title])=><span key={id} className="rounded-lg bg-slate-100 p-2 text-sm">{title} · {subjects.filter(s=>s.block_id===id).length} séquences</span>)}</div></div>}
          {selectedConductor && subjects.length>0 && <SequenceTrack key={selectedConductor.id} subjects={subjects} start={selectedConductor.name.split(" · ")[1]?.slice(0,5)??""} target={plannedSeconds(selectedConductor.name)} />}
          {!studioId&&mode!=="presenter"&&<BroadcastBoard />}

        </section>

        {formOpen && (mode === "writing" || mode === "timeline") && canEdit && (
          <SequenceDialog onDismiss={dismissForm} busy={saving}>
          <section className="rounded-2xl bg-white p-5 md:p-6">
            <div className="sticky top-0 z-10 mb-5 flex items-center justify-between gap-3 border-b bg-white py-3">
              <div>
                <h2 id="sequence-dialog-title" className="text-xl font-bold text-navy">
                  {editingId ? "Modifier la séquence" : "Ajouter une séquence au conducteur"}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  {selectedConductor?.name} · {selectedConductor?.air_date}
                </p>
              </div>
              <button
                type="button"
                onClick={dismissForm}
                className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100"
              >
                Fermer
              </button>
            </div>
            <form onSubmit={saveSubject} className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              <label className="space-y-1.5 text-sm font-medium">Bloc / thématique<select className="w-full rounded-lg border p-2" value={form.blockId??""} onChange={e=>{if(e.target.value==="new"){setForm(f=>({...f,blockId:crypto.randomUUID(),blockTitle:"Nouvelle thématique"}));return;}const s=subjects.find(x=>x.block_id===e.target.value);setForm(f=>({...f,blockId:s?.block_id??null,blockTitle:s?.block_title??""}));}}><option value="">Déroulé général</option><option value="new">+ Nouveau bloc</option>{form.blockId&&!subjects.some(s=>s.block_id===form.blockId)&&<option value={form.blockId}>{form.blockTitle||"Nouveau bloc"}</option>}{Array.from(new Map(subjects.filter(s=>s.block_id).map(s=>[s.block_id!,s.block_title??"Bloc"]))).map(([id,title])=><option key={id} value={id}>{title}</option>)}</select></label>
              {form.blockId&&!subjects.some(s=>s.block_id===form.blockId)&&<label className="space-y-1.5 text-sm font-medium">Nom de la thématique<input required maxLength={120} className="w-full rounded-lg border p-2" value={form.blockTitle??""} onChange={e=>setForm(f=>({...f,blockTitle:e.target.value}))}/></label>}
              <label className="space-y-1.5 text-sm font-medium text-slate-700">
                Titre de la séquence
                <input
                  required
                  maxLength={180-storedTitle(form.subjectType,"").length}
                  value={form.title}
                  onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal"
                  placeholder="Titre de la séquence"
                />
              </label>
              <label className="space-y-1.5 text-sm font-medium text-slate-700">
                Angle
                <input
                  maxLength={1000}
                  value={form.angle}
                  onChange={(event) => setForm((current) => ({ ...current, angle: event.target.value }))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal"
                  placeholder="Angle éditorial"
                />
              </label>
              <label className="space-y-1.5 text-sm font-medium text-slate-700">
                Émission
                {studioId?<span className="block rounded-lg border p-3">{selectedConductor?.name.split(" · ")[0]}</span>:<ShowPicker compact value={form.showName} onChange={showName=>setForm(current=>({...current,showName}))}/>}
              </label>
              <label className="space-y-1.5 text-sm font-medium text-slate-700">
                Type de séquence
                <select
                  value={form.subjectType}
                  onChange={(event) => {
                    if (isKind(event.target.value)) {
                      const subjectType = event.target.value;
                      setForm((current) => ({ ...current, subjectType, durationSeconds:editingId?current.durationSeconds:String(kinds.find(k=>k[0]===subjectType)?.[2]??60), speakerIds:subjectType==="Débat"?current.speakerIds:[], responsibleMemberId:subjectType==="Reportage"?current.responsibleMemberId:"" }));
                    }
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-normal"
                >
                  {kinds.map(([kind]) => (
                    <option key={kind} value={kind}>{kind}</option>
                  ))}
                </select>
              </label>
              <label className="space-y-1.5 text-sm font-medium text-slate-700">
                Événement éditorial lié
                <select
                  value={form.editorialEventId}
                  onChange={(event) => setForm((current) => ({ ...current, editorialEventId: event.target.value }))}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-normal"
                >
                  <option value="">Sujet autonome · aucun événement</option>
                  {editorialEvents.map((editorialEvent) => (
                    <option key={editorialEvent.id} value={editorialEvent.id}>
                      {editorialEvent.title} · {editorialEvent.priority}
                    </option>
                  ))}
                </select>
                {!editorialEvents.length && <span className="block text-xs font-normal text-slate-500">Aucun événement validé ou actif à rattacher.</span>}
              </label>
              {form.subjectType!=="Reportage"&&form.subjectType!=="Débat"&&<label className="space-y-1.5 text-sm font-medium text-slate-700">
                JRI responsable
                <select
                  value={form.jriId}
                  onChange={(event) => setForm((current) => ({ ...current, jriId: event.target.value }))}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-normal"
                >
                  <option value="">À affecter</option>
                  {journalists.map((journalist) => (
                    <option key={journalist.id} value={journalist.id}>{journalist.nom}</option>
                  ))}
                </select>
              </label>}
              <AssignmentPicker kind={form.subjectType} staffId={form.responsibleMemberId} speakerIds={form.speakerIds} onStaff={id=>setForm(f=>({...f,responsibleMemberId:id,jriId:""}))} onSpeakers={speakerIds=>setForm(f=>({...f,speakerIds}))} eager/>
              <label className="space-y-1.5 text-sm font-medium text-slate-700">
                Caméra / source vidéo
                <input
                  maxLength={120}
                  value={form.cameraSource}
                  onChange={(event) => setForm((current) => ({ ...current, cameraSource: event.target.value }))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal"
                  placeholder="Caméra 2, duplex LiveU…"
                />
              </label>
              <label className="space-y-1.5 text-sm font-medium text-slate-700">
                Durée (minutes : secondes)
                <span className="flex items-center gap-2"><input aria-label="Minutes" type="number" min={0} max={1440} value={Math.floor(Number(form.durationSeconds)/60)} onChange={e=>setForm(f=>({...f,durationSeconds:String(Math.max(0,Number(e.target.value))*60+Number(f.durationSeconds)%60)}))} className="w-full rounded-lg border p-2.5"/><span>:</span><input aria-label="Secondes" type="number" min={0} max={59} value={Number(form.durationSeconds)%60} onChange={e=>setForm(f=>({...f,durationSeconds:String(Math.floor(Number(f.durationSeconds)/60)*60+Math.min(59,Math.max(0,Number(e.target.value))))}))} className="w-full rounded-lg border p-2.5"/></span>
              </label>
              {form.subjectType!=="Débat"&&<><label className="space-y-1.5 text-sm font-medium text-slate-700 md:col-span-2 xl:col-span-3">
                Invités / intervenants de la séquence
                <input
                  value={form.guestNames}
                  onChange={(event) => setForm((current) => ({ ...current, guestNames: event.target.value }))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal"
                  placeholder="Séparez les noms par une virgule"
                />
              </label>
              <SpeakerPicker value={form.guestNames} onChange={guestNames=>setForm(old=>({...old,guestNames}))}/></>}
              <label className="space-y-1.5 text-sm font-medium text-slate-700 md:col-span-2 xl:col-span-3">
                Script présentateur
                <textarea
                  rows={3}
                  maxLength={12000}
                  value={form.script}
                  onChange={(event) => setForm((current) => ({ ...current, script: event.target.value }))}
                  className="w-full resize-y rounded-lg border border-slate-300 px-3 py-2.5 font-normal"
                  placeholder="Texte à lire à l’antenne"
                />
              </label>
              <label className="space-y-1.5 text-sm font-medium text-slate-700 md:col-span-2 xl:col-span-3">
                Notes plateau
                <textarea
                  rows={2}
                  maxLength={4000}
                  value={form.studioNotes}
                  onChange={(event) => setForm((current) => ({ ...current, studioNotes: event.target.value }))}
                  className="w-full resize-y rounded-lg border border-slate-300 px-3 py-2.5 font-normal"
                  placeholder="Consignes de réalisation, relances et points de vigilance"
                />
              </label>
              {error&&<p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800 md:col-span-2 xl:col-span-3">{error}</p>}
              <div className="sticky bottom-0 flex justify-end gap-3 border-t bg-white py-3 md:col-span-2 xl:col-span-3">
                <button
                  type="button"
                  onClick={dismissForm}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={saving||form.subjectType==="Reportage"&&!form.responsibleMemberId||form.subjectType==="Débat"&&form.speakerIds.length<2}
                  className="rounded-lg bg-accent px-5 py-2 text-sm font-semibold text-white disabled:opacity-50"
                >
                  {saving ? "Enregistrement…" : editingId ? "Enregistrer" : "Ajouter au conducteur"}
                </button>
              </div>
            </form>
          </section></SequenceDialog>
        )}

        {studioId&&selectedConductor&&<PresenterDesk key={studioId} conductorId={studioId} sequences={subjects}/>}
        {studioId&&mode==="writing"&&<StudioRundown subjects={subjects} clock={selectedConductor?.name.split(" · ")[1]?.slice(0,5)??""} canEdit={canEdit&&!subjects.some(s=>s.live_state==="antenne")} saving={saving} onEdit={openEditSubject} onNew={openNewSubject} onArchive={setSubjectToArchive} onMove={moveSubject}/>}
        {mode === "writing" && (
          <details open={!studioId} className="rounded-xl border border-slate-200 bg-white"><summary className="cursor-pointer p-4 font-semibold text-navy">Suivi de production et validation des séquences</summary><WritingTable
            clock={selectedConductor?.name.split(" · ")[1]?.slice(0,5)??""}
            subjects={subjects}
            loading={loading}
            canEdit={canEdit&&!subjects.some(s=>s.live_state==="antenne")}
            saving={saving}
            onWorkflow={(subject, workflowState) =>
              void patchSubject(subject.id, { workflowState })
            }
            onBroadcast={(subject, value) =>
              void patchSubject(subject.id, {
                broadcastAt: value ? new Date(value).toISOString() : null,
              })
            }
            onEdit={openEditSubject}
            onArchive={(subject) => setSubjectToArchive(subject)}
          /></details>
        )}
        {mode === "timeline" && (
          <TimelineBoard
            subjects={subjects}
            liveEvents={liveEvents}
            loading={loading}
            canEdit={canEdit}
            canControlLive={isLiveController}
            isJournalist={isJournalist}
            isRealisator={isRealisator}
            saving={saving}
            onMove={moveSubject}
            onEdit={openEditSubject}
            onPatch={patchSubject}
            onLiveAction={controlLive}
          />
        )}
        {mode === "presenter" && (
          <PresenterBoard
            subjects={subjects}
            loading={loading}
            saving={saving}
            onPatch={patchSubject}
          />
        )}
      </div>
      <ConfirmDialog
        open={!!subjectToArchive}
        title="Archiver ce sujet ?"
        description={subjectToArchive ? `« ${subjectToArchive.title} » sera retiré du conducteur actif; son historique sera conservé.` : "L’historique du sujet sera conservé."}
        confirmLabel="Archiver le sujet"
        pending={saving}
        error={error}
        onCancel={() => setSubjectToArchive(null)}
        onConfirm={() => { if (subjectToArchive) void archiveSubject(subjectToArchive); }}
      />
    </>
  );
}

function StudioRundown({subjects,clock,canEdit,saving,onEdit,onNew,onArchive,onMove}:{subjects:Subject[];clock:string;canEdit:boolean;saving:boolean;onEdit:(s:Subject)=>void;onNew:(s?:Subject)=>void;onArchive:(s:Subject)=>void;onMove:(s:Subject,d:-1|1)=>void}){
  const ordered=[...subjects].sort((a,b)=>a.position-b.position);
  const groups:{key:string;title:string;rows:Subject[]}[]=[];
  for(const s of ordered){const key=s.block_id??"general";const last=groups[groups.length-1];if(last?.key===key)last.rows.push(s);else groups.push({key,title:s.block_title||"Déroulé général",rows:[s]});}
  const [selected,setSelected]=useState<string|null>(null);
  const group=groups.find(g=>g.key===selected)??groups[0];
  let offset=0;const slots=new Map(ordered.map(s=>{const time=at(clock,offset);offset+=s.duration_seconds;return [s.id,time] as const}));
  return <section className={studioCss.editor}>
    <aside className={studioCss.blocks}><p className={studioCss.kicker}>PLAN DE L’ÉDITION</p><h2>Thématiques</h2>{groups.map((g,i)=><button type="button" key={g.key+"-"+i} aria-pressed={group===g} onClick={()=>setSelected(g.key)}><span>{String(i+1).padStart(2,"0")}</span><div><b>{g.title}</b><small>{g.rows.length} séquence(s) · {formatTime(g.rows.reduce((n,s)=>n+s.duration_seconds,0))}</small></div></button>)}{canEdit&&<button type="button" onClick={()=>onNew()}>+ Ajouter une séquence / thématique</button>}</aside>
    <div className={studioCss.editorContent}><div className={studioCss.toolbar}><div><p className={studioCss.kicker}>RÉDACTION DU CONDUCTEUR</p><h2>{group?.title??"Préparer l’édition"}</h2></div>{canEdit&&<button className={studioCss.primary} onClick={()=>onNew(group?.rows[0])}>+ Séquence</button>}</div>
    {!group&&<p className="py-10 text-center text-slate-500">Créez votre premier bloc ou ajoutez une séquence au déroulé général.</p>}
    {group?.rows.map(s=>{const i=ordered.findIndex(x=>x.id===s.id);return <article key={s.id} className={studioCss.editorRow}><div className={studioCss.editorTime}>{slots.get(s.id)}<small>{formatTime(s.duration_seconds)}</small></div><div><small>{readKind(s.title,s.subject_type)} · {SUBJECT_WORKFLOW.find(x=>x.value===s.workflow_state)?.label}</small><h3>{cleanTitle(s.title,s.subject_type)}</h3><p>{[s.jri_name,s.camera_source,...s.guest_names].filter(Boolean).join(" · ")||"Équipe / source à renseigner"}</p>{s.script&&<details><summary>Script présentateur</summary><p className="whitespace-pre-wrap">{s.script}</p></details>}{s.studio_notes&&<details><summary>Consignes régie</summary><p className="whitespace-pre-wrap">{s.studio_notes}</p></details>}</div>{canEdit&&<div className={studioCss.editorActions}><button disabled={saving||i===0} onClick={()=>onMove(s,-1)} aria-label="Monter la séquence">↑</button><button disabled={saving||i===ordered.length-1} onClick={()=>onMove(s,1)} aria-label="Descendre la séquence">↓</button><button onClick={()=>onEdit(s)}>Modifier</button><button disabled={saving} onClick={()=>onArchive(s)}>Archiver</button></div>}</article>})}
    </div>
  </section>;
}

function WritingTable({
  clock,
  subjects,
  loading,
  canEdit,
  saving,
  onWorkflow,
  onBroadcast,
  onEdit,
  onArchive,
}: {
  clock:string;
  subjects: Subject[];
  loading: boolean;
  canEdit: boolean;
  saving: boolean;
  onWorkflow: (subject: Subject, state: SubjectWorkflow) => void;
  onBroadcast: (subject: Subject, value: string) => void;
  onEdit: (subject: Subject) => void;
  onArchive: (subject: Subject) => void;
}) {
  let offset=0;
  const slots=new Map(subjects.map(subject=>{
    const begin=offset;
    offset+=subject.duration_seconds;
    return [subject.id,at(clock,begin)+" → "+at(clock,offset)] as const;
  }));
  return (
    <section className="overflow-hidden rounded-card border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
        <div>
          <h2 className="font-bold text-navy">Conducteur · séquences</h2>
          <p className="mt-1 text-xs text-slate-500">
            {subjects.length} séquence{subjects.length === 1 ? "" : "s"}
          </p>
        </div>
        <span className="rounded-lg bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-800">
          {kinds.length} types de séquences
        </span>
      </div>
      {loading ? (
        <p className="p-8 text-center text-sm text-slate-500">Chargement du conducteur…</p>
      ) : subjects.length === 0 ? (
        <p className="p-8 text-center text-sm text-slate-500">Ajoutez une séquence pour construire le conducteur.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1640px] text-left text-xs">
            <thead className="bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500">
              <tr>
                <th className="w-44 px-3 py-3">Séquence</th>
                <th className="w-48 px-3 py-3">Horaire prévu · durée</th>
                <th className="w-48 px-3 py-3">Angle</th>
                <th className="w-36 px-3 py-3">Émission</th>
                <th className="w-32 px-3 py-3">Type</th>
                <th className="w-32 px-3 py-3">JRI</th>
                {SUBJECT_WORKFLOW.map((step) => (
                  <th key={step.value} className="w-24 px-2 py-3 text-center">{step.label}</th>
                ))}
                <th className="w-32 px-3 py-3">Livré le</th>
                <th className="w-44 px-3 py-3">Diffusion</th>
                <th className="w-28 px-3 py-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {subjects.map((subject) => (
                <tr key={subject.id} className="align-top hover:bg-slate-50/70">
                  <td className="px-3 py-3 font-semibold text-navy">
                    {subject.block_title&&<small className="block text-slate-500">{subject.block_title}</small>}{cleanTitle(subject.title,subject.subject_type)}
                    {subject.editorial_event_title && <div className="mt-1 text-[10px] font-medium text-blue-700">Événement · {subject.editorial_event_title}</div>}
                  </td>
                  <td className="px-3 py-3 tabular-nums">{clock&&<div>{slots.get(subject.id)}</div>}{formatTime(subject.duration_seconds)}</td>
                  <td className="px-3 py-3 text-slate-600">{subject.angle || "—"}</td>
                  <td className="px-3 py-3 text-slate-600">{subject.show_name || "—"}</td>
                  <td className="px-3 py-3 text-slate-600">
                    {readKind(subject.title,subject.subject_type)}
                  </td>
                  <td className="px-3 py-3 text-slate-600">{subject.jri_name || "Non affecté"}</td>
                  {SUBJECT_WORKFLOW.map((step) => (
                    <td key={step.value} className="px-1.5 py-3 text-center">
                      <button
                        type="button"
                        disabled={!canEdit || saving || subject.workflow_state === step.value}
                        aria-label={`${subject.title} : ${step.label}`}
                        aria-pressed={subject.workflow_state === step.value}
                        onClick={() => onWorkflow(subject, step.value)}
                        className={workflowButtonStyle(subject.workflow_state === step.value)}
                      >
                        {subject.workflow_state === step.value ? "✓ " : ""}
                        {step.label}
                      </button>
                    </td>
                  ))}
                  <td className="whitespace-nowrap px-3 py-3 text-slate-600">
                    {formatDateTime(subject.delivered_at)}
                  </td>
                  <td className="px-3 py-3">
                    <input
                      type="datetime-local"
                      aria-label={`Heure de diffusion de ${subject.title}`}
                      disabled={!canEdit || saving}
                      value={toLocalDateTime(subject.broadcast_at)}
                      onBlur={(event) => {
                        const nextValue = event.currentTarget.value;
                        if (nextValue !== toLocalDateTime(subject.broadcast_at)) {
                          onBroadcast(subject, nextValue);
                        }
                      }}
                      className="w-40 rounded-md border border-slate-200 px-2 py-1.5 text-[11px] disabled:bg-slate-100"
                    />
                  </td>
                  <td className="whitespace-nowrap px-3 py-3">
                    {canEdit && (
                      <>
                        <button
                          type="button"
                          onClick={() => onEdit(subject)}
                          className="rounded-md px-2 py-1.5 font-semibold text-blue-700 hover:bg-blue-50"
                        >
                          Modifier
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => onArchive(subject)}
                          className="rounded-md px-2 py-1.5 font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                        >
                          Archiver
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function TimelineBoard({
  subjects,
  liveEvents,
  loading,
  canEdit,
  canControlLive,
  isJournalist,
  isRealisator,
  saving,
  onMove,
  onEdit,
  onPatch,
  onLiveAction,
}: {
  subjects: Subject[];
  liveEvents: LiveEvent[];
  loading: boolean;
  canEdit: boolean;
  canControlLive: boolean;
  isJournalist: boolean;
  isRealisator: boolean;
  saving: boolean;
  onMove: (subject: Subject, direction: -1 | 1) => void;
  onEdit: (subject: Subject) => void;
  onPatch: (id: string, changes: Record<string, unknown>) => Promise<Subject | null>;
  onLiveAction: (subject: Subject, action: "pret" | "demarrer" | "terminer" | "sauter" | "reinitialiser") => void;
}) {
  const orderedSubjects = [...subjects].sort((a, b) => a.position - b.position);
  const liveSubject = orderedSubjects.find((subject) => subject.live_state === "antenne") ?? null;
  const liveSubjectId = liveSubject?.id ?? null;
  const [clock, setClock] = useState(() => Date.now());
  useEffect(() => {
    if (!liveSubjectId) return;
    setClock(Date.now());
    const interval = window.setInterval(() => setClock(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, [liveSubjectId]);
  const liveSeconds = liveSubject?.actual_started_at
    ? Math.max(0, Math.floor((clock - new Date(liveSubject.actual_started_at).getTime()) / 1000))
    : 0;
  let elapsed = 0;
  return (
    <section className="rounded-card border border-slate-200 bg-white p-5 shadow-sm md:p-7">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-navy">Chronologie plateau</h2>
          <p className="mt-1 text-sm text-slate-500">
            Durée cumulée, invités par séquence, JRI et ordre du conducteur
          </p>
        </div>
        <div className="rounded-xl bg-slate-50 px-4 py-2 text-sm font-semibold text-navy">
          Durée totale · {formatTime(orderedSubjects.reduce((sum, item) => sum + item.duration_seconds, 0))}
        </div>
      </div>
      <div className={`mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 ${liveSubject ? "border-red-200 bg-red-50" : "border-slate-200 bg-slate-50"}`}>
        <div>
          <div className={`text-[10px] font-bold uppercase tracking-[0.18em] ${liveSubject ? "text-red-700" : "text-slate-500"}`}>
            {liveSubject ? "Séquence à l’antenne" : "Contrôle manuel du direct"}
          </div>
          <div className="mt-1 font-bold text-navy">{liveSubject?.title ?? "Aucune séquence en cours"}</div>
        </div>
        {liveSubject ? <div className="font-mono text-2xl font-black tabular-nums text-red-700">{formatTime(liveSeconds)}</div> : <span className="text-xs text-slate-500">En attente du top antenne</span>}
      </div>
      {loading ? (
        <p className="py-10 text-center text-sm text-slate-500">Chargement de la timeline…</p>
      ) : orderedSubjects.length === 0 ? (
        <p className="py-10 text-center text-sm text-slate-500">Aucune séquence dans ce conducteur.</p>
      ) : (
        <ol className="space-y-3">
          {orderedSubjects.map((subject, index) => {
            const startSeconds = elapsed;
            elapsed += subject.duration_seconds;
            return (
              <li key={subject.id} className="relative grid gap-4 rounded-2xl border border-slate-200 p-4 md:grid-cols-[120px_minmax(0,1fr)_auto] md:items-center">
                <div className="flex items-center gap-3 md:block">
                  <span className="text-lg font-black text-navy">{formatTime(startSeconds)}</span>
                  <span className="text-xs text-slate-500">+{formatTime(subject.duration_seconds)}</span>
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-bold text-navy">{subject.title}</h3>
                    <span className="rounded-full bg-blue-50 px-2 py-1 text-[10px] font-semibold text-blue-700">
                      {readKind(subject.title,subject.subject_type)}
                    </span>
                  </div>
                  {subject.angle && <p className="mt-1 text-sm text-slate-600">{subject.angle}</p>}
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                  {subject.editorial_event_title && <span>Événement · {subject.editorial_event_title}</span>}
                  <span>JRI · {subject.jri_name || "À affecter"}</span>
                  {subject.camera_source && <span>Caméra / source · {subject.camera_source}</span>}
                  <span>Émission · {subject.show_name || "À préciser"}</span>
                    <span>
                      Invités · {subject.guest_names.length ? subject.guest_names.join(", ") : "Aucun renseigné"}
                    </span>
                  </div>
                  {isJournalist && subject.jri_id && (
                    <label className="mt-3 block max-w-lg text-xs font-semibold text-slate-600">
                      Angle / retour JRI
                      <input
                        defaultValue={subject.angle}
                        onBlur={(event) => {
                          if (event.currentTarget.value !== subject.angle) {
                            void onPatch(subject.id, { angle: event.currentTarget.value });
                          }
                        }}
                        className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-normal"
                      />
                    </label>
                  )}
                  {isRealisator && (
                    <label className="mt-3 block max-w-lg text-xs font-semibold text-slate-600">
                      Caméra / source vidéo
                      <input
                        defaultValue={subject.camera_source}
                        maxLength={120}
                        onBlur={(event) => {
                          if (event.currentTarget.value !== subject.camera_source) {
                            void onPatch(subject.id, { cameraSource: event.currentTarget.value });
                          }
                        }}
                        className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-normal"
                        placeholder="Caméra 2, duplex LiveU…"
                      />
                    </label>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2 md:justify-end">
                  {canControlLive && (
                    <LiveControls subject={subject} saving={saving} canReset={canEdit} onAction={onLiveAction} />
                  )}
                  {canEdit && (
                    <>
                      <button
                        type="button"
                        disabled={saving || index === 0}
                        onClick={() => onMove(subject, -1)}
                        aria-label={`Monter ${subject.title}`}
                        className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-bold text-navy disabled:opacity-40"
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        disabled={saving || index === orderedSubjects.length - 1}
                        onClick={() => onMove(subject, 1)}
                        aria-label={`Descendre ${subject.title}`}
                        className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-bold text-navy disabled:opacity-40"
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        onClick={() => onEdit(subject)}
                        className="rounded-lg bg-slate-100 px-3 py-2 text-xs font-semibold text-navy hover:bg-slate-200"
                      >
                        Invités / JRI / durée
                      </button>
                    </>
                  )}
                  <span className="rounded-lg bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-600">
                    {subject.workflow_state === "diffuse" ? "Diffusé" : "En préparation"}
                  </span>
                </div>
              </li>
            );
          })}
        </ol>
      )}
      {!!liveEvents.length && (
        <details className="mt-6 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
          <summary className="cursor-pointer text-sm font-semibold text-navy">Journal du direct · {liveEvents.length} action{liveEvents.length === 1 ? "" : "s"}</summary>
          <ol className="mt-3 divide-y divide-slate-200">
            {liveEvents.slice(0, 30).map((event) => (
              <li key={event.id} className="flex flex-wrap justify-between gap-2 py-2 text-xs">
                <span className="text-slate-700"><strong className="text-navy">{event.action.replaceAll("_", " ")}</strong> · {orderedSubjects.find((subject) => subject.id === event.subject_id)?.title ?? "Séquence archivée"}{event.note ? ` · ${event.note}` : ""}</span>
                <time className="text-slate-400">{formatDateTime(event.occurred_at)} · {event.actor_name ?? "Utilisateur"}</time>
              </li>
            ))}
          </ol>
        </details>
      )}
    </section>
  );
}

function LiveControls({
  subject,
  saving,
  canReset,
  onAction,
}: {
  subject: Subject;
  saving: boolean;
  canReset: boolean;
  onAction: (subject: Subject, action: "pret" | "demarrer" | "terminer" | "sauter" | "reinitialiser") => void;
}) {
  const stateLabel: Record<Subject["live_state"], string> = {
    en_attente: "En attente",
    pret: "Prêt",
    antenne: "À l’antenne",
    termine: "Terminé",
    saute: "Sauté",
  };
  const stateStyle: Record<Subject["live_state"], string> = {
    en_attente: "bg-slate-100 text-slate-600",
    pret: "bg-emerald-50 text-emerald-700",
    antenne: "bg-red-100 text-red-700",
    termine: "bg-blue-50 text-blue-700",
    saute: "bg-amber-50 text-amber-800",
  };
  const actionButton = "rounded-lg px-2.5 py-2 text-[11px] font-semibold disabled:opacity-40";
  return (
    <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-slate-200 bg-white p-1.5">
      <span className={`rounded-md px-2 py-1 text-[10px] font-bold ${stateStyle[subject.live_state]}`}>{stateLabel[subject.live_state]}</span>
      {subject.live_state === "en_attente" && <button type="button" disabled={saving} onClick={() => onAction(subject, "pret")} className={`${actionButton} bg-emerald-50 text-emerald-800`}>Prêt</button>}
      {subject.live_state === "pret" && <button type="button" disabled={saving} onClick={() => onAction(subject, "demarrer")} className={`${actionButton} bg-red-600 text-white`}>Top antenne</button>}
      {(subject.live_state === "pret" || subject.live_state === "en_attente" || subject.live_state === "antenne") && <button type="button" disabled={saving} onClick={() => onAction(subject, "sauter")} className={`${actionButton} text-slate-600 hover:bg-slate-100`}>Sauter</button>}
      {subject.live_state === "antenne" && <button type="button" disabled={saving} onClick={() => onAction(subject, "terminer")} className={`${actionButton} bg-navy text-white`}>Terminer</button>}
      {canReset && (subject.live_state === "termine" || subject.live_state === "saute") && <button type="button" disabled={saving} onClick={() => onAction(subject, "reinitialiser")} className={`${actionButton} text-slate-500 hover:bg-slate-100`}>Réinitialiser</button>}
      {subject.actual_duration_seconds !== null && <span className="px-1 font-mono text-[10px] text-slate-500">Durée réelle · {formatTime(subject.actual_duration_seconds)}</span>}
    </div>
  );
}

function PresenterBoard({
  subjects,
  loading,
  saving,
  onPatch,
}: {
  subjects: Subject[];
  loading: boolean;
  saving: boolean;
  onPatch: (id: string, changes: Record<string, unknown>) => Promise<Subject | null>;
}) {
  const [drafts, setDrafts] = useState<Record<string, { script: string; studioNotes: string }>>({});

  useEffect(() => {
    setDrafts(
      Object.fromEntries(
        subjects.map((subject) => [
          subject.id,
          { script: subject.script, studioNotes: subject.studio_notes },
        ]),
      ),
    );
  }, [subjects]);

  return (
    <div className="space-y-5">
      <section className="grid gap-4 sm:grid-cols-3">
        <KpiCard label="Séquences antenne" value={subjects.length} hint="Dans ce conducteur" />
        <KpiCard
          label="Durée totale"
          value={formatTime(subjects.reduce((sum, subject) => sum + subject.duration_seconds, 0))}
          hint="Timing cumulé"
        />
        <KpiCard
          label="Intervenants prêts"
          value={`${subjects.filter((subject) => subject.presenter_ready).length}/${subjects.length}`}
          hint="Préparation plateau"
          tone="live"
        />
      </section>
      <section className="rounded-card border border-slate-200 bg-white p-5 shadow-sm md:p-7">
        <div className="mb-5">
          <h2 className="text-lg font-bold text-navy">Conducteur micro · scripts et notes plateau</h2>
          <p className="mt-1 text-sm text-slate-500">
            Chaque séquence regroupe le timing, le texte antenne et les invités préparés.
          </p>
        </div>
        {loading ? (
          <p className="py-10 text-center text-sm text-slate-500">Chargement des séquences…</p>
        ) : subjects.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-500">Aucun sujet n’est encore affecté à ce conducteur.</p>
        ) : (
          <div className="space-y-4">
            {[...subjects]
              .sort((a, b) => a.position - b.position)
              .map((subject, index) => {
                const draft = drafts[subject.id] ?? {
                  script: subject.script,
                  studioNotes: subject.studio_notes,
                };
                return (
                  <article key={subject.id} className="rounded-2xl border border-slate-200 p-4 md:p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="text-xs font-semibold uppercase tracking-wide text-blue-700">
                          Séquence {index + 1} · {formatTime(subject.duration_seconds)}
                        </div>
                        <h3 className="mt-1 text-lg font-bold text-navy">{subject.title}</h3>
                        <p className="mt-1 text-sm text-slate-600">{subject.angle || "Angle à préciser"}</p>
                        {subject.editorial_event_title && <p className="mt-2 text-xs font-semibold text-blue-800">Événement · {subject.editorial_event_title}</p>}
                      </div>
                      <span className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                        subject.presenter_ready
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-amber-50 text-amber-800"
                      }`}>
                        {subject.presenter_ready ? "Prêt antenne" : "Préparation à finaliser"}
                      </span>
                    </div>
                    <div className="mt-4 grid gap-4 lg:grid-cols-2">
                      <label className="text-sm font-semibold text-slate-700">
                        Script à l’antenne
                        <textarea
                          rows={5}
                          maxLength={12000}
                          value={draft.script}
                          onChange={(event) =>
                            setDrafts((current) => ({
                              ...current,
                              [subject.id]: { ...draft, script: event.target.value },
                            }))
                          }
                          className="mt-1.5 w-full resize-y rounded-lg border border-slate-300 px-3 py-2.5 font-normal"
                          placeholder="Texte, lancement, relances et transitions"
                        />
                      </label>
                      <label className="text-sm font-semibold text-slate-700">
                        Notes plateau
                        <textarea
                          rows={5}
                          maxLength={4000}
                          value={draft.studioNotes}
                          onChange={(event) =>
                            setDrafts((current) => ({
                              ...current,
                              [subject.id]: { ...draft, studioNotes: event.target.value },
                            }))
                          }
                          className="mt-1.5 w-full resize-y rounded-lg border border-slate-300 px-3 py-2.5 font-normal"
                          placeholder="Oreillette, placement, transitions et points de vigilance"
                        />
                      </label>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                      <div className="text-xs text-slate-500">
                        Intervenants · {subject.guest_names.length ? subject.guest_names.join(", ") : "aucun renseigné"}
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() =>
                            void onPatch(subject.id, {
                              presenterReady: !subject.presenter_ready,
                            })
                          }
                          className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-navy disabled:opacity-50"
                        >
                          {subject.presenter_ready ? "Repasser en préparation" : "Marquer prêt"}
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() =>
                            void onPatch(subject.id, {
                              script: draft.script,
                              studioNotes: draft.studioNotes,
                            })
                          }
                          className="rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
                        >
                          {saving ? "Enregistrement…" : "Enregistrer"}
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
          </div>
        )}
      </section>
    </div>
  );
}

function SequenceTrack({subjects,target,start:clock}:{subjects:Subject[];target:number|null;start:string}) {
  const [choice,select]=useState("");
  const ordered=[...subjects].sort((a,b)=>a.position-b.position);
  const live=ordered.find(s=>s.live_state==="antenne");
  const active=ordered.find(s=>s.id===choice)??live??ordered[0];
  if(!active) return null;
  const total=ordered.reduce((n,s)=>n+s.duration_seconds,0);
  const index=ordered.indexOf(active);
  const start=ordered.slice(0,index).reduce((n,s)=>n+s.duration_seconds,0);
  const completed=ordered.filter(s=>s.live_state==="termine").reduce((n,s)=>n+s.duration_seconds,0);
  return <section className="aos-track rounded-xl border bg-white p-5">
    <div className="flex flex-wrap justify-between gap-3">
      <h2 className="font-bold">Déroulé de l’émission</h2>
      <span>{formatTime(completed)} / {formatTime(total)} · durée prévue des séquences terminées</span>
    </div>
    {target!==null&&<div className="mt-4">
      <div className="flex justify-between gap-2 text-sm"><span>Durée cible · {formatTime(target)}</span>
        <b className={total>target?"text-red-400":"text-cyan-300"}>{total>target?"Dépassement":"Temps disponible"} · {formatTime(Math.abs(target-total))}</b></div>
      <progress aria-label="Temps programmé" className="w-full accent-cyan-400" max={target} value={Math.min(total,target)}/>
    </div>}
    <div className="my-4 flex gap-1 overflow-x-auto pb-2">
      {ordered.map((s,i)=><button key={s.id} type="button" style={{flex:Math.max(1,s.duration_seconds)+" 0 0px"}}
        data-state={s.live_state} aria-pressed={s===active} title={s.title+" · "+formatTime(s.duration_seconds)}
        aria-label={(i+1)+" "+s.title+" "+formatTime(s.duration_seconds)} onClick={()=>select(s.id)}>{i+1}</button>)}
    </div>
    <div className="flex flex-wrap items-center gap-3">
      <button type="button" className="aos-chip" disabled={!index} onClick={()=>select(ordered[index-1].id)} aria-label="Sujet précédent">←</button>
      <div aria-live="polite" className="flex-1 min-w-0 break-words">
        <b>{active.title}</b><p className="text-sm text-slate-500">{clock ? at(clock,start)+" → "+at(clock,start+active.duration_seconds) : "Début prévu +"+formatTime(start)} · Durée {formatTime(active.duration_seconds)} · {active.live_state.replaceAll("_"," ")}</p>
      </div>
      <button type="button" className="aos-chip" disabled={index===ordered.length-1} onClick={()=>select(ordered[index+1].id)} aria-label="Sujet suivant">→</button>
      {live && <button type="button" className="aos-chip" aria-pressed={!choice} onClick={()=>select("")}>Suivre l’antenne</button>}
    </div>
  </section>;
}

function EditionPanel({item,edit,busy,studio,change}:{item:Conductor;edit:boolean;busy:boolean;studio:boolean;change:(action:string,fields?:Record<string,unknown>)=>Promise<void>}){
 const state=item.workflow_state;
 const labels:Record<string,string>={brouillon:"Brouillon",en_construction:"En préparation",a_valider:"À valider",valide:"Validé",modifie:"Modifié",transfere_antenne:"Transféré à l’antenne",clos:"Clôturé",verrouille:"Verrouillé"};
 const draft=["brouillon","modifie","en_construction"].includes(state);
 const button=(action:string,label:string)=><button type="button" className="aos-chip" onClick={()=>{if(!["close","archive"].includes(action)||window.confirm(label+" cette édition ?"))void change(action)}}>{label}</button>;
 return <section className="rounded-2xl border border-slate-200 bg-white p-5 text-navy shadow-sm">
   <div className="flex flex-wrap items-center justify-between gap-3"><div><small className="font-semibold text-blue-700">{item.air_date} · {labels[state]??state}</small><h2 className="text-xl font-bold">{item.name}</h2><p>{item.presenter_name||"Présentation à préciser"}</p></div>
   {edit&&<fieldset disabled={busy} className="flex flex-wrap gap-2">
   {draft&&button("submit","Soumettre à validation")}
   {state==="a_valider"&&button("approve","Valider")}
   {["valide","a_valider"].includes(state)&&button("returnDraft","Reprendre")}
   {["valide","transfere_antenne"].includes(state)&&button("close","Clôturer")}
   {state==="clos"&&!studio&&button("archive","Archiver")}
   </fieldset>}</div>
   {edit&&draft?<details className="mt-3"><summary className="cursor-pointer font-semibold text-blue-800">Présentation et textes d’antenne</summary>
    <form onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);void change("header",{presenter:f.get("presenter"),opening:f.get("opening"),closing:f.get("closing")})}}>
    <fieldset disabled={busy} className="mt-3 grid gap-3 sm:grid-cols-2">
    <label className="sm:col-span-2">Présentation<input name="presenter" list="tv-presenters" className="block w-full rounded-lg border p-2" maxLength={200} defaultValue={item.presenter_name}/></label>
    <label>Ouverture<textarea className="block w-full rounded-lg border p-3" rows={4} name="opening" maxLength={5000} defaultValue={item.opening_text}/></label>
    <label>Clôture<textarea className="block w-full rounded-lg border p-3" rows={4} name="closing" maxLength={5000} defaultValue={item.closing_text}/></label>
    <button className="aos-chip">Enregistrer</button></fieldset></form></details>:<>
    {item.opening_text&&<p className="mt-3 whitespace-pre-wrap"><b>Ouverture</b><br/>{item.opening_text}</p>}
    {item.closing_text&&<p className="mt-3 whitespace-pre-wrap"><b>Clôture</b><br/>{item.closing_text}</p>}</>}
   {edit&&!studio&&item.show_id&&<details className="mt-3"><summary className="cursor-pointer font-semibold text-blue-800">Dupliquer pour une autre date</summary>
   <form className="mt-3 flex flex-wrap gap-3" onSubmit={e=>{e.preventDefault();void change("copy",{date:new FormData(e.currentTarget).get("date")})}}>
   <input type="date" aria-label="Nouvelle date de diffusion" name="date" required className="rounded-lg border p-2"/><button disabled={busy} className="aos-chip">Dupliquer les séquences</button></form>
   <p className="mt-2 text-sm">Les textes et les intervenants sont repris. Les affectations et le chronomètre repartent à zéro.</p></details>}
 </section>
}
