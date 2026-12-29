"use client";

import {canAccessProductionModule,canManageGuests} from "@/lib/production";
import {SequenceGuests} from "./sequence-guests";
import {acceptsGuests} from "@/lib/rundown";
import {confirmAction} from "@/components/action-confirmation";
import {EditionQR} from "./edition-qr";
import {ConductorDownload,EditionTools} from "./edition-tools";
import {EditionPolls} from "./edition-polls";
import {AiConductorDialog} from "./ai-conductor-dialog";
import {AssignmentPicker} from "./assignment-picker";
import {SequenceDialog} from "./sequence-dialog";

import { at,category,cleanTitle,isKind,kinds,readKind,storedTitle,sequenceFields,requiresResponsible,type Kind } from "@/lib/rundown";
import { BroadcastBoard } from "./broadcast-board";
import {LaunchEditionButton} from "./launch-edition-button";
import Link from "next/link";
import studioCss from "./antenna-studio.module.css";
import { PresenterDesk } from "./presenter-desk";
import { useNewsroomRealtime } from "@/lib/use-newsroom-realtime";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { PageHeader } from "@/components/page-header";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { authenticatedRequest } from "@/lib/api-client";
import { findShow, plannedSeconds } from "@/lib/show-catalog";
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
  planned_duration_seconds?:number|null;planned_start?:string|null;edition_theme?:string;
  presenter_name:string;opening_text:string;closing_text:string;workflow_state:string;show_id:string|null;
  id: string;
  name: string;
  air_date: string;
  created_at: string;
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
    durationSeconds: "120",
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
  const deniedGuests=useTeamStore(state=>state.deniedModules);
  const profiles=canAccessProductionModule(appRole,roleMetiers,"guests",deniedGuests)&&canManageGuests(appRole,roleMetiers);
  const canEdit =
    appRole === "admin" ||
    hasBusinessRole(roleMetiers, "directeur_information") ||
    hasBusinessRole(roleMetiers, "redacteur_en_chef") ||
    hasBusinessRole(roleMetiers, "chef_edition");
  const isJournalist = (hasBusinessRole(roleMetiers, "journaliste")||hasBusinessRole(roleMetiers, "correspondant")) && appRole !== "admin";
  const isRealisator = hasBusinessRole(roleMetiers, "realisateur") && appRole !== "admin";
  const isLiveController = canControlLive(appRole, roleMetiers);
  const canWriteText=canEdit||hasBusinessRole(roleMetiers,"presentateur");
  const [conductors, setConductors] = useState<Conductor[]>([]);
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
  const [aiOpen,setAiOpen]=useState(false);
  const [focusedSequence,setFocusedSequence]=useState("");
  const initialForm=useRef("");
  async function dismissForm(){if(saving)return;if(initialForm.current!==JSON.stringify(form)&&!await confirmAction("Abandonner les modifications de cette séquence ?"))return;setFormOpen(false);}

  const [subjectToArchive, setSubjectToArchive] = useState<Subject | null>(null);
  const selectedConductor = conductors.find((conductor) => conductor.id === selectedId) ?? null;
  const fields=sequenceFields(form.subjectType);
  const aiTarget=selectedConductor?.planned_duration_seconds||plannedSeconds(selectedConductor?.name??"")||0;
  const canGenerate=canEdit&&mode==="writing"&&!loading&&!saving&&!!selectedConductor&&["brouillon","en_construction","modifie"].includes(selectedConductor.workflow_state)&&aiTarget>=60;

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
  }, [loadConductors]);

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
    if(requiresResponsible(form.subjectType)&&!form.responsibleMemberId){setError("Sélectionnez le JRI responsable.");return;}
    if(form.subjectType==="Débat"&&(form.speakerIds.length<2||form.speakerIds.length>4)){setError("Sélectionnez deux à quatre intervenants.");return;}
    setSaving(true);
    setError(null);
    setNotice(null);
    const previous=editingId?subjects.find(s=>s.id===editingId):undefined;
    const previousKind=previous?readKind(previous.title,previous.subject_type):null;
    const kindChanged=previousKind!==null&&previousKind!==form.subjectType;
    const payload = {
      title: storedTitle(form.subjectType,form.title),
      subjectType: category(form.subjectType),
      durationSeconds: Number(form.durationSeconds),
      ...(!editingId?{blockId:form.blockId??null,blockTitle:form.blockTitle??"",showName:selectedConductor?.name.split(" · ")[0]??form.showName,angle:fields.summaryLabel?form.angle:"",script:fields.scriptLabel?form.script:""}:{}),
      ...(editingId&&fields.summaryLabel?{angle:form.angle}:{}),
      ...(editingId&&fields.scriptLabel?{script:form.script}:{}),
      ...(requiresResponsible(form.subjectType)?{responsibleMemberId:form.responsibleMemberId,...(previous?.responsible_member_id!==form.responsibleMemberId&&previous?.jri_id?{jriId:null}:{})}:kindChanged&&previousKind!==null&&requiresResponsible(previousKind)?{responsibleMemberId:null,jriId:null}:{}),
      ...(form.subjectType==="Débat"?{speakerIds:form.speakerIds}:kindChanged&&previousKind==="Débat"?{speakerIds:[],guestNames:[]}:{}),
      ...(acceptsGuests(form.subjectType)?{guestNames:form.guestNames.split(",").map(n=>n.trim()).filter(Boolean)}:kindChanged&&previousKind&&acceptsGuests(previousKind)?{guestNames:[]}:{}),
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
    const draft={...emptySubject(),blockId:inBlock?.block_id??null,blockTitle:inBlock?.block_title??"",showName:findShow(title)?.name??(plannedSeconds(title)?title.split(" · ")[0]:"")};
    initialForm.current=JSON.stringify(draft);setForm(draft);
    setFormOpen(true);
    setError(null);
    setNotice(null);
  };

  const openEditSubject = (subject: Subject) => {
    setEditingId(subject.id);
    const draft:SubjectForm={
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
    };
    initialForm.current=JSON.stringify(draft);setForm(draft);
    setFormOpen(true);
    setError(null);
    setNotice(null);
  };

  const totalDuration = useMemo(
    () => subjects.reduce((total, subject) => total + subject.duration_seconds, 0),
    [subjects],
  );

  const studioOrdered=useMemo(()=>[...subjects].sort((a,b)=>a.position-b.position),[subjects]);
  const focused=studioOrdered.find(s=>s.id===focusedSequence)??studioOrdered.find(s=>s.live_state==="antenne")??studioOrdered.find(s=>sequenceFields(readKind(s.title,s.subject_type)).scriptLabel)??studioOrdered[0];
  const title =
    mode === "writing"
      ? "Studio de rédaction"
      : mode === "timeline"
        ? "Pipeline des sujets"
        : "Présentation et chronométrage";

  return (
    <>
      {studioId?<header className="aos-studio-head"><div><small>TV+ AOS · CONDUCTEUR</small><h1>{selectedConductor?.name.split(" · ")[0]??"Édition"}</h1><p>{selectedConductor?.air_date} · {selectedConductor?.name.split(" · ").slice(1).join(" · ")}</p></div><div className="aos-studio-actions"><Link href="/production/conducteurs">← Toutes les émissions</Link>{selectedConductor&&<LaunchEditionButton id={studioId} state={selectedConductor.workflow_state} live={subjects.some(s=>s.live_state==="antenne")} disabled={loading||saving||!subjects.length}/>}</div></header>:<PageHeader
        eyebrow={mode === "presenter" ? "Espace antenne" : "Production éditoriale"}
        title={title}
        description={
          mode === "writing"
            ? "Un conducteur par émission et par date, avec suivi des sujets jusqu’à la diffusion."
            : mode === "timeline"
              ? "Organisez les séquences, ajustez les durées et vérifiez les affectations."
              : "Rédigez et enregistrez les textes avant la prise d’antenne."
        }
        actions={
          mode==="timeline"&&profiles?<Link className="aos-chip" href="/production/invites">Profils des invités</Link>:mode === "writing" && canEdit && selectedId ? (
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

      <div className={studioId?"space-y-3 p-3 md:p-4":"space-y-6 p-5 md:p-8"}>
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

        <section className={studioId?"hidden":"grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4"}>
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
          {!studioId&&canEdit&&mode==="writing"&&selectedConductor&&<div><button type="button" className="aos-chip" disabled={!canGenerate} onClick={()=>setAiOpen(true)}>Générer un conducteur avec l’IA</button>{subjects.length>0&&<small className="ml-2 text-slate-500">La proposition sera enregistrée séparément.</small>}</div>}
          {!studioId&&selectedConductor&&<div className="flex flex-wrap gap-2"><EditionTools key={selectedConductor.id} id={selectedConductor.id} canManage={canEdit}/></div>}
          {!studioId&&selectedConductor&&<EditionPanel key={selectedConductor.id+selectedConductor.updated_at} item={selectedConductor} edit={mode==="writing"&&canEdit} studio={!!studioId} busy={saving} change={changeEdition}/>}
          {!studioId&&mode==="writing" && canEdit && <details className="rounded-xl border bg-white p-4" open={!conductors.length}><summary className="cursor-pointer font-bold text-blue-800">+ Nouveau conducteur d’émission</summary><ConductorCreator saving={saving} conductors={conductors} create={createConductor}
            open={id=>{setSelectedId(id);setNotice("Conducteur sélectionné.");}}/></details>}
          {!studioId&&selectedConductor && subjects.some(s=>s.block_id)&&<div className="rounded-xl border bg-white p-4"><h3 className="font-bold text-navy">Blocs de l’édition</h3><div className="mt-2 flex flex-wrap gap-2">{Array.from(new Map(subjects.filter(s=>s.block_id).map(s=>[s.block_id!,s.block_title??"Bloc"]))).map(([id,title])=><span key={id} className="rounded-lg bg-slate-100 p-2 text-sm">{title} · {subjects.filter(s=>s.block_id===id).length} séquences</span>)}</div></div>}
          {!studioId&&selectedConductor&&<div className="flex flex-wrap items-center gap-3">{mode!=="presenter"&&<Link className="aos-chip" href={"/production/presentateur/preparation?edition="+encodeURIComponent(selectedId)}>Écrire les textes</Link>}<LaunchEditionButton id={selectedId} state={selectedConductor.workflow_state} live={subjects.some(s=>s.live_state==="antenne")} disabled={loading||saving||!subjects.length}/></div>}
          {!studioId&&mode!=="presenter"&&selectedConductor && subjects.length>0 && <SequenceTrack key={selectedConductor.id} subjects={subjects} start={selectedConductor.planned_start?.slice(0,5)||selectedConductor.name.split(" · ")[1]?.match(/^\d\d:\d\d/)?.[0]||""} target={selectedConductor.planned_duration_seconds||plannedSeconds(selectedConductor.name)} />}
          {!studioId&&mode!=="presenter"&&<BroadcastBoard />}

        </section>

        {aiOpen&&selectedConductor&&<AiConductorDialog separate={subjects.length>0} key={"ai-"+selectedConductor.id} edition={selectedConductor} target={aiTarget} onClose={()=>setAiOpen(false)} onApplied={async()=>{setAiOpen(false);await loadDetail(selectedId);setNotice("Conducteur IA enregistré en brouillon.");}}/>}
        {formOpen && (mode === "writing" || mode === "timeline") && canEdit && (
          <SequenceDialog onDismiss={dismissForm} busy={saving}>
          <section className="rounded-2xl bg-white p-5 md:p-6">
            <div className="sticky top-0 z-10 mb-5 flex items-center justify-between gap-3 border-b bg-white py-3">
              <div>
                <h2 id="sequence-dialog-title" className="text-xl font-bold text-navy">
                  {editingId ? "Modifier la séquence" : "Ajouter une séquence"}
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
            <form onSubmit={saveSubject} className="space-y-4">
              <fieldset disabled={saving} className="space-y-4">
                <label className="block space-y-1.5 text-sm font-semibold text-slate-700">
                  Type de séquence
                  <select autoFocus value={form.subjectType} onChange={event=>{
                    const kind=event.target.value;
                    if(!isKind(kind))return;
                    setForm(current=>({...current,subjectType:kind,
                      title:!editingId&&(!current.title.trim()||current.title===current.subjectType)?(["Générique","Publicité","Ouverture","Conclusion","Titres","Annonce"].includes(kind)?kind:""):current.title,
                      durationSeconds:String(kinds.find(k=>k[0]===kind)?.[2]??60),
                      guestNames:acceptsGuests(kind)?current.guestNames:"",
                      speakerIds:kind==="Débat"?current.speakerIds:[],
                      responsibleMemberId:requiresResponsible(kind)?current.responsibleMemberId:""
                    }));
                    setError(null);
                  }} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-3 text-base text-navy">
                    {kinds.map(([kind])=><option key={kind} value={kind}>{kind}</option>)}
                  </select>
                </label>
                <label className="block space-y-1.5 text-sm font-semibold text-slate-700">
                  {fields.titleLabel} *
                  <input required maxLength={180-storedTitle(form.subjectType,"").length} value={form.title} onChange={e=>setForm(f=>({...f,title:e.target.value}))} className="w-full rounded-lg border border-slate-300 px-3 py-3 font-normal" placeholder={fields.titleLabel}/>
                </label>
                <label className="block space-y-1.5 text-sm font-semibold text-slate-700">Durée (minutes : secondes) *
                  <span className="flex items-center gap-3"><input required aria-label="Minutes" type="number" min={0} max={1440} value={Math.floor(Number(form.durationSeconds)/60)} onChange={e=>setForm(f=>({...f,durationSeconds:String(Math.max(0,Math.floor(Number(e.target.value)))*60+Number(f.durationSeconds)%60)}))} className="w-full rounded-lg border p-2.5"/><span>:</span><input required aria-label="Secondes" type="number" min={0} max={59} value={Number(form.durationSeconds)%60} onChange={e=>setForm(f=>({...f,durationSeconds:String(Math.floor(Number(f.durationSeconds)/60)*60+Math.min(59,Math.max(0,Math.floor(Number(e.target.value)))))}))} className="w-full rounded-lg border p-2.5"/></span>
                </label>
                {acceptsGuests(form.subjectType)&&<SequenceGuests value={form.guestNames} onChange={guestNames=>setForm(f=>({...f,guestNames}))}/>}
                {(requiresResponsible(form.subjectType)||form.subjectType==="Débat")&&<AssignmentPicker key={form.subjectType} kind={form.subjectType} staffId={form.responsibleMemberId} speakerIds={form.speakerIds} onStaff={id=>setForm(f=>({...f,responsibleMemberId:id}))} onSpeakers={speakerIds=>setForm(f=>({...f,speakerIds}))} eager/>}
                {fields.summaryLabel&&<label className="block space-y-1.5 text-sm font-semibold text-slate-700">
                  {fields.summaryLabel} <span className="font-normal text-slate-500">(facultatif)</span>
                  <textarea rows={2} maxLength={1000} value={form.angle} onChange={e=>setForm(f=>({...f,angle:e.target.value}))} className="w-full resize-y rounded-lg border border-slate-300 px-3 py-2.5 font-normal" placeholder={fields.summaryLabel}/>
                </label>}
                {fields.scriptLabel&&<label className="block space-y-1.5 text-sm font-semibold text-slate-700">
                  {fields.scriptLabel} <span className="font-normal text-slate-500">(facultatif)</span>
                  <textarea rows={3} maxLength={12000} value={form.script} onChange={e=>setForm(f=>({...f,script:e.target.value}))} className="w-full resize-y rounded-lg border border-slate-300 px-3 py-2.5 font-normal" placeholder="Texte à lire à l’antenne…"/>
                </label>}
              </fieldset>
              {error&&<p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800 ">{error}</p>}
              <div className="sticky bottom-0 flex justify-end gap-3 border-t bg-white py-3">
                <button
                  type="button"
                  onClick={dismissForm}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={saving||requiresResponsible(form.subjectType)&&!form.responsibleMemberId||form.subjectType==="Débat"&&form.speakerIds.length<2}
                  className="rounded-lg bg-accent px-5 py-2 text-sm font-semibold text-white disabled:opacity-50"
                >
                  {saving ? "Enregistrement…" : editingId ? "Enregistrer" : "Ajouter au conducteur"}
                </button>
              </div>
            </form>
          </section></SequenceDialog>
        )}

        
        {studioId&&mode==="writing"&&selectedConductor&&<section className={studioCss.console} aria-label="Console de l’émission">
          <div className={studioCss.consoleBar}>
            <div><p className={studioCss.kicker}>Studio de préparation</p><h2>{selectedConductor.presenter_name||"Présentation à préciser"}</h2><p>{subjects.length} séquences · {formatTime(totalDuration)} programmées</p></div>
            <div className={studioCss.consoleActions}>
              {canEdit&&<button type="button" className={studioCss.primary} disabled={saving||loading||subjects.some(s=>s.live_state==="antenne")||["clos","archive"].includes(selectedConductor.workflow_state)} onClick={()=>openNewSubject()}>+ Ajouter une séquence</button>}
              {canEdit&&<button type="button" className={studioCss.secondary} disabled={!canGenerate} onClick={()=>setAiOpen(true)}>{subjects.length?"Variante IA":"Générer le conducteur IA"}</button>}
              {canWriteText&&<button type="button" className={studioCss.secondary} onClick={()=>{
                const board=document.getElementById("textes-presentateur");
                board?.scrollIntoView({block:"nearest"});
                board?.querySelector<HTMLSelectElement>("select")?.focus();
              }}>Lancements IA</button>}
              {profiles&&<Link className={studioCss.secondary} target="_blank" href="/production/invites">Profils des invités</Link>}
              <ConductorDownload key={studioId} id={studioId}/>
              <details className={studioCss.consoleMenu}><summary>Autres actions</summary><div><EditionTools key={studioId} id={studioId} canManage={canEdit} showPolls={false}/></div></details>
              <details className={studioCss.consoleMenu}><summary>Édition</summary><div><EditionPanel key={selectedConductor.id+selectedConductor.updated_at} item={selectedConductor} edit={canEdit} studio busy={saving} change={changeEdition}/></div></details>
            </div>
          </div>
          <div className={studioCss.consoleGrid}>
            <div className={studioCss.consoleRundown}>
              <StudioRundown subjects={subjects} clock={selectedConductor.planned_start?.slice(0,5)||selectedConductor.name.split(" · ")[1]?.slice(0,5)||""} canEdit={canEdit&&!["clos","archive"].includes(selectedConductor.workflow_state)&&!subjects.some(s=>s.live_state==="antenne")} saving={saving} onEdit={openEditSubject} onNew={openNewSubject} onArchive={setSubjectToArchive} onMove={moveSubject} focusedId={focused?.id} onFocus={setFocusedSequence}/>
            </div>
            <div className={studioCss.consoleScripts} id="console-textes"><PresenterBoard key={selectedId} conductorId={selectedId} subjects={subjects.filter(s=>s.conductor_id===selectedId)} loading={loading} saving={saving} canWrite={canWriteText&&!["archive","verrouille"].includes(selectedConductor.workflow_state)} retrospective={selectedConductor.workflow_state==="clos"} onPatch={patchSubject} focusedId={focused?.id} onFocus={setFocusedSequence}/></div>
            <aside className={studioCss.consoleSide}><h2 className="text-xl font-bold">Messages et prompteur</h2>
              <StudioLiveSummary subjects={studioOrdered} target={selectedConductor.planned_duration_seconds||plannedSeconds(selectedConductor.name)} conductorId={selectedId}/>
              <section className={studioCss.audienceControls}><h2>Interactivité</h2><p>Participation du public à cette édition</p><div><EditionQR key={studioId} id={studioId} canManage={canEdit}/>{canEdit&&<EditionPolls id={studioId}/>}</div></section>
              <PresenterDesk key={selectedId} conductorId={selectedId} sequences={subjects.filter(s=>s.conductor_id===selectedId)} view="console" focusedId={focused?.id}/>
            </aside>
          </div>
        </section>}
        {mode === "writing" && !studioId && (
          <details className="rounded-xl border border-slate-200 bg-white"><summary className="cursor-pointer p-4 font-semibold text-navy">Suivi de production (options avancées)</summary><WritingTable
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
        {mode==="presenter"&&!studioId&&selectedConductor&&<><PresenterBoard key={selectedId} conductorId={selectedId} subjects={subjects.filter(s=>s.conductor_id===selectedId)} loading={loading} saving={saving} canWrite={canWriteText&&!["archive","verrouille"].includes(selectedConductor.workflow_state)} retrospective={selectedConductor.workflow_state==="clos"} onPatch={patchSubject}/><EditionQR key={selectedId} id={selectedId} canManage={canEdit}/><PresenterDesk key={selectedId} conductorId={selectedId} sequences={subjects.filter(s=>s.conductor_id===selectedId)}/></>}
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

function StudioRundown({subjects,clock,canEdit,saving,onEdit,onNew,onArchive,onMove,focusedId,onFocus}:{subjects:Subject[];clock:string;canEdit:boolean;saving:boolean;onEdit:(s:Subject)=>void;onNew:(s?:Subject)=>void;onArchive:(s:Subject)=>void;onMove:(s:Subject,d:-1|1)=>void;focusedId?:string;onFocus:(id:string)=>void}){
 const ordered=[...subjects].sort((a,b)=>a.position-b.position);
 let offset=0;
 return <section className={studioCss.consoleList} aria-label="Conducteur">
  <header><div><p className={studioCss.kicker}>Plan de l’édition</p><h2>Conducteur</h2></div><span>{ordered.length} séq.</span></header>
  <p className={studioCss.panelHint}>Cliquez sur une séquence pour écrire son texte au centre.</p>
  <div className={studioCss.sequenceList}>
   {!ordered.length&&<p className={studioCss.panelHint}>Ajoutez votre première séquence.</p>}
   {ordered.map((s,i)=>{const time=at(clock,offset);offset+=s.duration_seconds;const kind=readKind(s.title,s.subject_type);const selected=s.id===focusedId;const group=s.block_title||"Déroulé général";const newGroup=i===0||group!==(ordered[i-1].block_title||"Déroulé général");return <div key={s.id} className={studioCss.listItem}>
    {newGroup&&<h3 className={studioCss.groupLabel}>{group}</h3>}
    <article className={studioCss.consoleSequence} data-selected={selected} data-live={s.live_state==="antenne"}>
     <button type="button" className={studioCss.sequenceSelect} aria-pressed={selected} onClick={()=>onFocus(s.id)}>
      <span className={studioCss.sequenceMeta}><span>{String(i+1).padStart(2,"0")} · {kind}</span><span>{time} · {formatTime(s.duration_seconds)}</span></span>
      <strong>{cleanTitle(s.title,s.subject_type)}</strong>
      <span className={studioCss.sequenceMeta}><span>{s.live_state==="antenne"?"En direct":s.live_state==="termine"?"Diffusée":s.live_state==="saute"?"Sautée":"Programmée"}</span>{sequenceFields(kind).scriptLabel&&<span>{s.script.trim()?"Texte prêt":"Texte à écrire"}</span>}</span>
     </button>
     {selected&&<div className={studioCss.selectedDetails}>{s.angle&&<p>{s.angle}</p>}{[s.jri_name,s.camera_source,...s.guest_names].some(Boolean)&&<p>{[s.jri_name,s.camera_source,...s.guest_names].filter(Boolean).join(" · ")}</p>}{s.studio_notes&&<details><summary>Consignes régie</summary><p>{s.studio_notes}</p></details>}
      {canEdit&&<div className={studioCss.editorActions}><button type="button" disabled={saving||i===0} onClick={()=>onMove(s,-1)} aria-label="Monter la séquence">↑</button><button type="button" disabled={saving||i===ordered.length-1} onClick={()=>onMove(s,1)} aria-label="Descendre la séquence">↓</button><button type="button" disabled={saving} onClick={()=>onEdit(s)}>Modifier</button><button type="button" disabled={saving} onClick={()=>onArchive(s)}>Archiver</button></div>}
     </div>}
    </article></div>})}
  </div>
  {canEdit&&<button type="button" className={studioCss.secondary} disabled={saving} onClick={()=>onNew()}>+ Ajouter une séquence</button>}
 </section>;
}

function StudioLiveSummary({subjects,target,conductorId}:{subjects:Subject[];target:number|null;conductorId:string}){
 const active=subjects.find(s=>s.live_state==="antenne"),next=subjects.find(s=>s.live_state==="en_attente"||s.live_state==="pret");
 const done=subjects.filter(s=>s.live_state==="termine"||s.live_state==="saute").length;
 const total=subjects.reduce((n,s)=>n+s.duration_seconds,0);
 const [now,setNow]=useState(()=>Date.now());
 useEffect(()=>{if(!active?.id)return;setNow(Date.now());const timer=window.setInterval(()=>setNow(Date.now()),1000);return()=>window.clearInterval(timer)},[active?.id]);
 const elapsed=active?.actual_started_at?Math.max(0,Math.floor((now-Date.parse(active.actual_started_at))/1000)):0;
 const remaining=active?active.duration_seconds-elapsed:0;
 const time=(n:number)=>[Math.floor(Math.abs(n)/3600),Math.floor(Math.abs(n)/60)%60,Math.abs(n)%60].map(x=>String(x).padStart(2,"0")).join(":");
 return <section className={studioCss.consoleLive}>
  <header><h2>Direct et prompteur</h2><span data-live={!!active}>{active?"En direct":"Hors antenne"}</span></header>
  <p className={studioCss.kicker}>{active?"Temps restant":"Durée programmée"}</p><strong className={studioCss.liveNumber} data-overrun={remaining<0}>{active?(remaining<0?"+":"")+time(remaining):time(total)}</strong>
  {active&&<p className={studioCss.liveTitle}>{cleanTitle(active.title,active.subject_type)}</p>}
  <progress aria-label="Séquences traitées" max={Math.max(1,subjects.length)} value={done}/>
  <p>{done}/{subjects.length} séquences traitées {target!=null&&total!==target?" · "+(total>target?"Dépassement ":"Reste ")+time(total-target):""}</p>
  {next&&<div className={studioCss.nextSequence}><small>À suivre</small><b>{cleanTitle(next.title,next.subject_type)}</b></div>}
  <Link className={studioCss.regieLink} href={"/production/regie?edition="+encodeURIComponent(conductorId)}>Ouvrir la régie ↗</Link>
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
                  {(canEdit||isJournalist)&&["Reportage","Duplex","Sujet"].includes(readKind(subject.title,subject.subject_type))&&<label className="mt-3 block max-w-xs text-xs font-semibold text-slate-600">État de production<select className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2 text-sm" value={subject.workflow_state} disabled={saving} onChange={e=>{const workflowState=e.target.value;if(isSubjectWorkflow(workflowState))void onPatch(subject.id,{workflowState})}}>{SUBJECT_WORKFLOW.map(step=><option key={step.value} value={step.value}>{step.label}</option>)}</select></label>}
                  {isJournalist && (subject.jri_id||subject.responsible_member_id) && (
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
    en_attente: "Prêt",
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
      {(subject.live_state === "pret" || subject.live_state === "en_attente") && <button type="button" disabled={saving} onClick={async() => {if(await confirmAction("Donner le top antenne pour cette séquence ?"))onAction(subject, "demarrer")}} className={`${actionButton} bg-red-600 text-white`}>Top antenne</button>}
      {(subject.live_state === "pret" || subject.live_state === "en_attente" || subject.live_state === "antenne") && <button type="button" disabled={saving} onClick={() => onAction(subject, "sauter")} className={`${actionButton} text-slate-600 hover:bg-slate-100`}>Sauter</button>}
      {subject.live_state === "antenne" && <button type="button" disabled={saving} onClick={() => onAction(subject, "terminer")} className={`${actionButton} bg-navy text-white`}>Terminer</button>}
      {canReset && (subject.live_state === "termine" || subject.live_state === "saute") && <button type="button" disabled={saving} onClick={() => onAction(subject, "reinitialiser")} className={`${actionButton} text-slate-500 hover:bg-slate-100`}>Réinitialiser</button>}
      {subject.actual_duration_seconds !== null && <span className="px-1 font-mono text-[10px] text-slate-500">Durée réelle · {formatTime(subject.actual_duration_seconds)}</span>}
    </div>
  );
}

function PresenterBoard({conductorId,subjects,loading,saving,canWrite,onPatch,focusedId,onFocus,retrospective=false}:{conductorId:string;subjects:Subject[];loading:boolean;saving:boolean;canWrite:boolean;onPatch:(id:string,changes:Record<string,unknown>)=>Promise<Subject|null>;focusedId?:string;onFocus?:(id:string)=>void;retrospective?:boolean}){
 const ordered=useMemo(()=>[...subjects].sort((a,b)=>a.position-b.position),[subjects]);
 type Draft={script:string;notes:string;baseScript:string;baseNotes:string;needsReview?:boolean};
 const [drafts,setDrafts]=useState<Record<string,Draft>>({});
 const [busy,setBusy]=useState<string|null>(null);
 const [messages,setMessages]=useState<Record<string,{error:boolean;text:string}>>({});
 const pending=useRef(false);
 const [autoSave,setAutoSave]=useState(true);
 const [context,setContext]=useState(""),[aiBusy,setAiBusy]=useState(false),[aiStatus,setAiStatus]=useState(""),[aiError,setAiError]=useState("");
 const eligible=(s:Subject)=>!!sequenceFields(readKind(s.title,s.subject_type)).scriptLabel&&(retrospective||!["antenne","termine","saute"].includes(s.live_state));
 const getDraft=(s:Subject):Draft=>drafts[s.id]??{script:s.script,notes:s.studio_notes,baseScript:s.script,baseNotes:s.studio_notes};
 const isDirty=(d:Draft)=>d.script!==d.baseScript||d.notes!==d.baseNotes;
 const hasConflict=(s:Subject,d:Draft)=>(d.script!==d.baseScript&&s.script!==d.baseScript)||(d.notes!==d.baseNotes&&s.studio_notes!==d.baseNotes);
 const unsaved=Object.values(drafts).filter(isDirty).length;
 const missing=ordered.filter(s=>eligible(s)&&!getDraft(s).script.trim()&&!s.script.trim());
 const focused=ordered.find(s=>s.id===focusedId);
 const activeIndex=ordered.findIndex(s=>s.id===focusedId);
 const compact=!!onFocus;
 const allScripts=ordered.filter(s=>sequenceFields(readKind(s.title,s.subject_type)).scriptLabel||s.script.trim());
 async function generateScripts(targets:Subject[],replaceExisting=false){
  if(!canWrite||saving||pending.current||!targets.length)return;
  if(replaceExisting&&targets.some(s=>getDraft(s).script.trim())&&!await confirmAction("Remplacer le texte affiché par une proposition IA ? Le texte enregistré restera intact tant que vous ne l’enregistrez pas manuellement."))return;
  if(pending.current)return;
  pending.current=true;setAiBusy(true);setAiError("");let done=0;
  try{
   for(let offset=0;offset<targets.length;offset+=5){
    const batch=targets.slice(offset,offset+5);
    setAiStatus("Rédaction IA : "+done+" / "+targets.length+" textes…");
    const response=await authenticatedRequest("/api/production/conductors/"+encodeURIComponent(conductorId)+"/scripts/ai",{method:"POST",timeoutMs:45000,feedback:false,body:JSON.stringify({ids:batch.map(s=>s.id),context})}) as {scripts:{id:string;script:string;version:string}[]};
    if(!Array.isArray(response.scripts)||response.scripts.length!==batch.length||!batch.every(s=>response.scripts.some(r=>r.id===s.id&&typeof r.script==="string"&&r.script.trim()&&r.version===s.updated_at)))throw Error("Le conducteur a changé ou la réponse est incomplète. Actualisez puis réessayez.");
    setDrafts(old=>{const next={...old};for(const s of batch){const r=response.scripts.find(v=>v.id===s.id)!;next[s.id]={...(old[s.id]??{script:s.script,notes:s.studio_notes,baseScript:s.script,baseNotes:s.studio_notes}),script:r.script,needsReview:true};}return next;});
    setMessages(old=>{const next={...old};for(const s of batch)next[s.id]={error:false,text:"Proposition IA à relire avant enregistrement."};return next;});
    done+=batch.length;
   }
   setAiStatus(done+" texte(s) généré(s). Relisez et enregistrez les propositions.");
  }catch(e){setAiStatus(done?done+" texte(s) généré(s) et conservé(s).":"");setAiError(e instanceof Error?e.message:"Génération impossible.");}
  finally{pending.current=false;setAiBusy(false);}
 }
 useEffect(()=>{if(!unsaved)return;const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue="";};window.addEventListener("beforeunload",warn);return()=>window.removeEventListener("beforeunload",warn);},[unsaved]);
 function update(s:Subject,patch:Partial<Pick<Draft,"script"|"notes">>){
  setDrafts(old=>({...old,[s.id]:{...(old[s.id]??{script:s.script,notes:s.studio_notes,baseScript:s.script,baseNotes:s.studio_notes}),...patch}}));
  setMessages(old=>{const copy={...old};delete copy[s.id];return copy;});
 }
 async function save(s:Subject,automatic=false){
  const d=getDraft(s);
  if(!canWrite||saving||pending.current||!isDirty(d)||hasConflict(s,d)||(automatic&&d.needsReview))return;
  pending.current=true;setBusy(s.id);
  const patch:Record<string,unknown>={expectedUpdatedAt:s.updated_at};
  if(d.script!==d.baseScript)patch.script=d.script;
  if(!retrospective&&d.notes!==d.baseNotes)patch.studioNotes=d.notes;
  try{
   const saved=await onPatch(s.id,patch);
   if(!saved)throw Error("Le texte n’a pas été enregistré. Votre saisie est conservée. Réessayez.");
   setDrafts(old=>{const copy={...old};delete copy[s.id];return copy;});
   setMessages(old=>({...old,[s.id]:{error:false,text:(automatic?"Sauvegarde automatique · ":"Texte enregistré · ")+new Date().toLocaleTimeString("fr-FR",{hour:"2-digit",minute:"2-digit",timeZone:"Africa/Libreville"})}}));
  }catch(e){setMessages(old=>({...old,[s.id]:{error:true,text:e instanceof Error?e.message:"Enregistrement impossible."}}));}
  finally{pending.current=false;setBusy(null);}
 }
 // Queue one save at a time; do not automatically retry failed writes or approve generated text.
 const nextAuto=canWrite&&autoSave&&!saving&&!busy&&!aiBusy?ordered.find(s=>{const d=drafts[s.id];return !!d&&isDirty(d)&&!d.needsReview&&!hasConflict(s,d)&&!messages[s.id]?.error;}):undefined;
 const autoRef=useRef<()=>void>(()=>{});
 autoRef.current=()=>{if(nextAuto)void save(nextAuto,true)};
 const autoKey=nextAuto?JSON.stringify([nextAuto.id,nextAuto.updated_at,drafts[nextAuto.id]?.script,drafts[nextAuto.id]?.notes]):"";
 useEffect(()=>{if(!autoKey)return;const timer=window.setTimeout(()=>autoRef.current(),2200);return()=>window.clearTimeout(timer)},[autoKey]);
 return <section id="textes-presentateur" className={compact?studioCss.scriptPanel:"scroll-mt-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6"}>
  <header className="mb-3"><h2 className="text-xl font-bold text-navy">Textes du présentateur</h2><p className="mt-1 text-sm text-slate-600">{compact?allScripts.filter(s=>s.script.trim()).length+" / "+allScripts.length+" textes enregistrés":canWrite?"Écrivez ou collez vos textes puis enregistrez.":"Consultez les textes de chaque séquence."}</p></header>
  {canWrite&&<div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm"><label className="flex items-center gap-2 font-semibold text-navy"><input type="checkbox" checked={autoSave} onChange={e=>setAutoSave(e.target.checked)}/> Sauvegarde automatique</label><span role="status" className="text-xs text-slate-600">{busy?"Enregistrement en cours…":unsaved?nextAuto?"Sauvegarde après une courte pause…":"Modifications à vérifier ou à enregistrer":"Tous les textes sont à jour"}</span><p className="w-full text-xs text-slate-600">Les saisies manuelles sont enregistrées après 2 secondes de pause. Les propositions IA nécessitent une relecture et un enregistrement manuel.</p></div>}
  {retrospective&&<p role="status" className="mb-3 rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-900">Émission clôturée : vous pouvez compléter les textes à titre documentaire. L’émission reste clôturée et son historique de diffusion ne change pas. Les textes générés après diffusion ne constituent pas une transcription.</p>}
  {!canWrite&&<p className="mb-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700">Lecture seule : cette édition est verrouillée ou votre rôle ne permet pas la rédaction des scripts.</p>}
  {compact&&focused&&<div className={studioCss.scriptNav}><button type="button" disabled={activeIndex<=0} aria-label="Séquence précédente" onClick={()=>onFocus?.(ordered[activeIndex-1].id)}>←</button><label><span>Séquence sélectionnée</span><select value={focused.id} onChange={e=>onFocus?.(e.target.value)}>{ordered.map((s,i)=><option key={s.id} value={s.id}>{i+1}. {cleanTitle(s.title,s.subject_type)}{drafts[s.id]&&isDirty(drafts[s.id])?" · non enregistré":""}</option>)}</select></label><button type="button" disabled={activeIndex<0||activeIndex>=ordered.length-1} aria-label="Séquence suivante" onClick={()=>onFocus?.(ordered[activeIndex+1].id)}>→</button></div>}
  {canWrite&&ordered.length>0&&!ordered.some(eligible)&&<p className="mb-3 text-sm text-slate-700">Aucun lancement disponible pour l’IA. Choisissez une séquence avec texte qui reste à diffuser.</p>}
  {canWrite&&ordered.some(eligible)&&<section className="mb-4 space-y-3 rounded-xl border border-blue-200 bg-blue-50 p-4">
   <div><h3 className="text-lg font-bold text-navy">Lancements du présentateur · IA</h3><p className="text-sm text-slate-700">L’assistant utilise les thèmes, les séquences, les angles et les durées de votre conducteur.</p></div>
   <details><summary className="cursor-pointer text-sm font-semibold">Ajouter des informations vérifiées (facultatif)</summary><textarea aria-label="Informations vérifiées pour l’assistant IA" className="mt-2 w-full rounded-lg border bg-white p-3" rows={3} maxLength={3000} disabled={aiBusy||busy!==null||saving} value={context} onChange={e=>setContext(e.target.value)} placeholder="Collez les faits, les chiffres confirmés ou les précisions éditoriales ici…"/></details>
   {compact&&focused&&(eligible(focused)?
     <button type="button" className="rounded-lg bg-blue-700 px-3 py-2 text-sm font-bold text-white disabled:opacity-50"
       disabled={aiBusy||busy!==null||saving||hasConflict(focused,getDraft(focused))}
       onClick={()=>void generateScripts([focused],true)}>
       {aiBusy?"Rédaction en cours…":getDraft(focused).script.trim()?"Réécrire ce lancement avec l’IA":"Rédiger ce lancement avec l’IA"}
     </button>:
     <p className="text-sm text-slate-700">Sélectionnez une séquence compatible ci-dessus.</p>)}
   {missing.length>0&&<div><button type="button" className="text-sm font-semibold text-blue-800 underline disabled:opacity-50" disabled={aiBusy||busy!==null||saving} onClick={()=>void generateScripts(missing)}>Générer les textes manquants ({missing.length})</button></div>}
   <p className="text-xs text-slate-600">Relisez la proposition puis cliquez sur « Enregistrer le texte ». Le texte enregistré reste intact jusque-là.</p>
   {aiStatus&&<p role="status" className="text-sm font-semibold text-blue-900">{aiStatus}</p>}{aiError&&<p role="alert" className="text-sm font-semibold text-red-700">{aiError}</p>}
  </section>}
  {unsaved>0&&<p role="status" className="mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{unsaved} séquence(s) avec des modifications non enregistrées.</p>}
  {compact&&focused&&!sequenceFields(readKind(focused.title,focused.subject_type)).scriptLabel&&!focused.script.trim()&&<p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-600">Cette séquence ne nécessite pas de texte présentateur. Sélectionnez une autre séquence pour rédiger.</p>}
  {!ordered.length?<p className="rounded-lg bg-slate-50 p-5 text-sm">{loading?"Chargement…":"Aucune séquence dans ce conducteur."}</p>:<div className="space-y-4">
   {ordered.map((s,i)=>{
    if(compact&&s.id!==focusedId)return null;
    if(!sequenceFields(readKind(s.title,s.subject_type)).scriptLabel&&!s.script.trim())return null;
    const d=getDraft(s),dirty=isDirty(d),changed=hasConflict(s,d),locked=busy!==null||saving||aiBusy;
    const message=messages[s.id];
    return <article key={s.id} className="rounded-xl border border-slate-200 p-4">
     <div className="mb-3 flex flex-wrap items-start justify-between gap-2"><div><p className="text-xs font-semibold text-slate-500">Séquence {i+1} · {readKind(s.title,s.subject_type)} · {formatTime(s.duration_seconds)}</p><h3 className="mt-1 text-lg font-bold text-navy">{cleanTitle(s.title,s.subject_type)}</h3></div><span className="text-sm font-semibold text-slate-600">{dirty?(d.needsReview?"Proposition IA à relire":"À enregistrer"):s.script.trim()?"Texte enregistré":"Aucun texte"}</span></div>
     <label className="block text-sm font-semibold text-navy">Texte à lire à l’antenne<textarea className="mt-2 w-full resize-y rounded-xl border border-slate-400 bg-white p-3 text-base font-normal leading-7 text-slate-900" rows={compact?10:4} maxLength={12000} readOnly={!canWrite||locked} value={d.script} onChange={e=>update(s,{script:e.target.value})} placeholder="Écrivez ou collez le texte ici…"/></label>
     <details className="mt-2 text-sm"><summary className="cursor-pointer font-semibold text-slate-600">Consignes de régie (facultatif)</summary><textarea aria-label={"Consignes de régie, séquence "+(i+1)} className="mt-2 w-full rounded-lg border p-3" rows={3} maxLength={4000} value={d.notes} readOnly={!canWrite||locked||retrospective} onChange={e=>update(s,{notes:e.target.value})}/></details>
     {changed&&<div role="alert" className="mt-2 rounded-lg bg-amber-50 p-3 text-sm"><p>Un autre collaborateur a modifié ce texte. Votre saisie est conservée.</p><details><summary>Voir la version enregistrée</summary><p className="whitespace-pre-wrap">{s.script}</p><p className="whitespace-pre-wrap">{s.studio_notes}</p></details><button type="button" className="underline" disabled={locked} onClick={async()=>{if(await confirmAction("Remplacer votre saisie par la version enregistrée ?"))setDrafts(old=>{const copy={...old};delete copy[s.id];return copy;})}}>Reprendre la version enregistrée</button></div>}
     <div className="mt-3 flex flex-wrap items-center gap-3">{!compact&&canWrite&&eligible(s)&&<button type="button" disabled={locked||changed} className="rounded-lg border border-blue-400 bg-blue-50 px-4 py-3 font-bold text-blue-800 disabled:opacity-50" onClick={()=>void generateScripts([s],true)}>{d.script.trim()?"Réécrire avec l’IA":"Générer avec l’IA"}</button>}{canWrite&&<button type="button" disabled={locked||!dirty||changed} className="rounded-lg bg-blue-700 px-5 py-3 font-bold text-white disabled:opacity-50" onClick={()=>void save(s)}>{busy===s.id?"Enregistrement…":"Enregistrer le texte"}</button>}{message&&<p role={message.error?"alert":"status"} className={"text-sm font-semibold "+(message.error?"text-red-700":"text-green-800")}>{message.text}</p>}</div>
    </article>;
   })}
  </div>}
 </section>;
}

function SequenceTrack({subjects,target,start:clock}:{subjects:Subject[];target:number|null;start:string}) {
 const ordered=[...subjects].sort((a,b)=>a.position-b.position);
 const total=ordered.reduce((n,s)=>n+s.duration_seconds,0);
 const done=ordered.filter(s=>s.live_state==="termine").length;
 const skipped=ordered.filter(s=>s.live_state==="saute").length;
 const live=ordered.find(s=>s.live_state==="antenne");
 const labels={en_attente:"Prête",pret:"Prête",antenne:"En direct",termine:"Diffusée",saute:"Sautée"};
 const duration=(s:number)=>[Math.floor(s/3600),Math.floor(s/60)%60,s%60].map(x=>String(x).padStart(2,"0")).join(":");
 let offset=0;
 return <section className="rounded-2xl border bg-white p-4 text-slate-900">
 <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-xl font-bold">Déroulé de l’émission</h2><b>{done} / {ordered.length} diffusées · {skipped} sautées</b></div>
 <div className="my-3 flex flex-wrap gap-4 text-sm"><span>Programmé · {duration(total)}</span>{target!=null&&<><span>Créneau · {duration(target)}</span><b className={total>target?"text-red-700":"text-blue-800"}>{total===target?"Durée équilibrée":(total>target?"Dépassement · ":"Reste à programmer · ")+duration(Math.abs(target-total))}</b></>}</div>
 <progress className="w-full accent-blue-700" aria-label="Séquences traitées" max={ordered.length} value={done+skipped}/>
 <p className="my-3 text-sm">{live?"En direct · "+live.title:"Aucune séquence en direct"} · Sélectionnez une ligne pour lire les consignes.</p>
 <div className="max-h-[55vh] overflow-auto rounded-xl border">
 {ordered.map((s,i)=>{
 const begin=offset;offset+=s.duration_seconds;
 const time=(t:number)=>clock?at(clock,t):"+"+duration(t);
 return <div key={s.id}>
 {s.block_title&&s.block_title!==ordered[i-1]?.block_title&&<h3 className="bg-slate-100 px-4 py-2 text-sm font-bold">{s.block_title}</h3>}
 <details className="border-b" style={{background:s===live?"#fff1f1":"white"}}>
 <summary className="cursor-pointer p-3 hover:bg-blue-50 focus-visible:outline-blue-600">
 <span className="inline-grid w-[95%] gap-2 align-middle md:grid-cols-[160px_minmax(0,1fr)_145px]">
 <span className="text-sm tabular-nums"><b>{time(begin)}</b> → {time(offset)}<br/>Durée {duration(s.duration_seconds)}</span>
 <span className="min-w-0 break-words"><small>{i+1} · {readKind(s.title,s.subject_type)}</small><strong className="block">{cleanTitle(s.title,s.subject_type)}</strong>
 <small>{[s.responsible_name||s.jri_name,s.camera_source,...(s.guest_names??[])].filter(Boolean).join(" · ")}</small></span>
 <span className="text-sm"><b className={s===live?"text-red-700":s.live_state==="pret"?"text-green-700":"text-blue-900"}>{labels[s.live_state]}</b><br/>Séquence enregistrée</span>
 </span></summary>
 <dl className="grid gap-3 bg-slate-50 p-4 text-sm sm:grid-cols-2">{[["Angle",s.angle],["Texte antenne",s.script],["Consignes régie",s.studio_notes],["Durée réelle",s.actual_duration_seconds==null?"":duration(s.actual_duration_seconds)]].map(([title,value])=><div key={title}><dt className="font-bold">{title}</dt><dd className="whitespace-pre-wrap break-words">{value||"Non renseigné"}</dd></div>)}</dl>
 </details></div>})}</div></section>;
}

function EditionPanel({item,edit,busy,studio,change}:{item:Conductor;edit:boolean;busy:boolean;studio:boolean;change:(action:string,fields?:Record<string,unknown>)=>Promise<void>}){
 const state=item.workflow_state;
 const labels:Record<string,string>={brouillon:"Brouillon",en_construction:"En préparation",a_valider:"À valider",valide:"Validé",modifie:"Modifié",transfere_antenne:"Transféré à l’antenne",clos:"Clôturé",verrouille:"Verrouillé"};
 const draft=["brouillon","modifie","en_construction"].includes(state);
 const button=(action:string,label:string)=><button type="button" className="aos-chip" onClick={async()=>{if(!["close","archive"].includes(action)||await confirmAction(label+" cette édition ?"))void change(action)}}>{label}</button>;
 return <section className="rounded-2xl border border-slate-200 bg-white p-5 text-navy shadow-sm">
   <div className="flex flex-wrap items-center justify-between gap-3"><div><small className="font-semibold text-blue-700">{item.air_date} · {labels[state]??state}</small><h2 className="text-xl font-bold">{item.name}</h2><p>{item.presenter_name||"Présentation à préciser"}</p></div>
   {edit&&<fieldset disabled={busy} className="flex flex-wrap gap-2">
   {["valide","transfere_antenne"].includes(state)&&button("close","Clôturer")}
   {state==="clos"&&!studio&&button("archive","Archiver")}
   </fieldset>}</div>
   {edit&&draft?<details className="mt-3"><summary className="cursor-pointer font-semibold text-blue-800">Informations de l’émission et textes d’ouverture / de fin</summary>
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

