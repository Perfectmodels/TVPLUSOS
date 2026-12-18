"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { ConferenceProposals } from "@/components/conference-proposals";
import { ATTENDANCE_LABELS, isConferenceJournalist } from "@/lib/conference-journalists";
import { PageHeader } from "@/components/page-header";
import { authenticatedRequest } from "@/lib/api-client";
import { canManageEditorial } from "@/lib/editorial";
import {
  CONFERENCE_STATUSES,
  CONFERENCE_TYPES,
  DECISION_STATUSES,
  DECISION_TYPES,
  isEnumValue,
  MISSION_PRIORITIES,
  MISSION_STATUSES,
  TASK_STATUSES,
} from "@/lib/governance";
import { useTeamStore } from "@/lib/store";

type EditionOption={id:string;name:string;air_date:string};
type SubjectOption={id:string;title:string;angle:string;responsible_name:string;accountId:string|null;editorial_event_id:string|null};
type UserOption = { id: string; nom: string; roleMetier: string | null; roleMetiers: string[]; role: string };
type EventOption = { id: string; title: string; country: string; priority: string; status: string };
type WatchOption = { id: string; title: string; country: string; status: string; urgency: string };
type Participant = { id: string; nom: string; attendance: string; present_at?: string|null };
type Conference = {
  id: string; title: string; conference_type: string; starts_at: string; description: string;
  status: string; moderator_id: string | null; moderator_name: string | null;
  participants: Participant[]; events: { id: string; title: string; agenda_note: string; position: number }[];
};
type Decision = {
  id: string; conference_id: string | null; event_id: string | null; watch_item_id: string | null;
  decision_type: string; rationale: string; status: string; assigned_to: string | null;
  assignee_name: string | null; due_at: string | null; event_title: string | null; mission_id: string | null;
};
type Mission = {
  id: string; decision_id: string | null; event_id: string | null; subject_id: string | null;
  title: string; description: string; location: string; priority: string; status: string;
  assigned_to: string | null; assignee_name: string | null; starts_at: string | null; due_at: string | null;
  event_title: string | null;
  subject_title?:string|null;conductor_id?:string|null;archive_count?:number;
};
type EditorialTask = {
  id: string; mission_id: string; title: string; description: string; status: string;
  assigned_to: string | null; assignee_name: string | null; due_at: string | null;
};
type GovernanceData = {
  conferences: Conference[]; decisions: Decision[]; missions: Mission[];
  tasks: EditorialTask[]; events: EventOption[]; watchItems: WatchOption[]; users: UserOption[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isGovernanceData(value: unknown): value is GovernanceData {
  return isRecord(value) && Array.isArray(value.conferences) && Array.isArray(value.decisions) &&
    Array.isArray(value.missions) && Array.isArray(value.tasks) && Array.isArray(value.events) && Array.isArray(value.watchItems) &&
    Array.isArray(value.users);
}

function localInputDate(date: Date) {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function formatDate(value: string | null) {
  return value
    ? new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value))
    : "Sans échéance";
}

const label = (options: readonly { value: string; label: string }[], value: string) =>
  options.find((option) => option.value === value)?.label ?? value;

const fieldClass = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal text-slate-800";
const labelClass = "space-y-1.5 text-sm font-semibold text-slate-700";

export function EditorialGovernance({ initialTab = "conferences" }: { initialTab?: "conferences" | "decisions" | "missions" }) {
  const appRole = useTeamStore((state) => state.appRole);
  const roleMetiers = useTeamStore((state) => state.roleMetiers);
  const currentUserId = useTeamStore((state) => state.userId);
  const canManage = canManageEditorial(appRole, roleMetiers);
  const [data, setData] = useState<GovernanceData>({ conferences: [], decisions: [], missions: [], tasks: [], events: [], watchItems: [], users: [] });
  const [tab, setTab] = useState<"conferences" | "decisions" | "missions">(initialTab);
  useEffect(() => { setTab(initialTab); }, [initialTab]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [conferenceFormOpen, setConferenceFormOpen] = useState(false);
  const [decisionFormOpen, setDecisionFormOpen] = useState(false);
  const [missionFormOpen, setMissionFormOpen] = useState(false);
  const [editions,setEditions]=useState<EditionOption[]>([]),[editionId,setEditionId]=useState(""),[subjects,setSubjects]=useState<SubjectOption[]>([]),[subjectId,setSubjectId]=useState("");
  const [optionsLoading,setOptionsLoading]=useState(false);
  useEffect(()=>{if(!missionFormOpen||!canManage)return;let live=true;void authenticatedRequest("/api/editorial/mission-options").then(v=>{if(live)setEditions((v as {editions:EditionOption[]}).editions)}).catch(e=>{if(live)setError(e instanceof Error?e.message:"Éditions indisponibles.")});return()=>{live=false}},[missionFormOpen,canManage]);
  useEffect(()=>{setSubjectId("");setSubjects([]);if(!editionId){setOptionsLoading(false);return;}let live=true;setOptionsLoading(true);void authenticatedRequest("/api/editorial/mission-options?edition="+encodeURIComponent(editionId)).then(v=>{if(live)setSubjects((v as {subjects:SubjectOption[]}).subjects)}).catch(e=>{if(live)setError(e instanceof Error?e.message:"Séquences indisponibles.")}).finally(()=>{if(live)setOptionsLoading(false)});return()=>{live=false}},[editionId]);
  const [taskMissionId, setTaskMissionId] = useState<string | null>(null);
  const [taskForm, setTaskForm] = useState({ title: "", description: "", assignedTo: "", dueAt: "" });
  const [conferenceForm, setConferenceForm] = useState({
    title: "", conferenceType: "generale", startsAt: localInputDate(new Date()), description: "",
    moderatorId: "", participantIds: [] as string[], eventIds: [] as string[],
  });
  const [decisionForm, setDecisionForm] = useState({
    conferenceId: "", eventId: "", watchItemId: "", decisionType: "traiter", rationale: "",
    assignedTo: "", dueAt: "",
  });
  const [missionForm, setMissionForm] = useState({
    decisionId: "", eventId: "", title: "", description: "", location: "", priority: "normale",
    assignedTo: "", startsAt: "", dueAt: "",
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const payload = await authenticatedRequest("/api/editorial/governance");
      if (!isGovernanceData(payload)) throw new Error("Les données de gouvernance éditoriale sont invalides.");
      setData(payload);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Impossible de charger les conférences et missions.");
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

  const createConference = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    await runAction(async () => {
      await authenticatedRequest("/api/editorial/conferences", {
        method: "POST",
        body: JSON.stringify({
          ...conferenceForm,
          startsAt: new Date(conferenceForm.startsAt).toISOString(),
          moderatorId: conferenceForm.moderatorId || null,
        }),
      });
      setConferenceFormOpen(false);
      setConferenceForm({ title: "", conferenceType: "generale", startsAt: localInputDate(new Date()), description: "", moderatorId: "", participantIds: [], eventIds: [] });
    }, "La conférence a été planifiée.");
  };

  const updateConferenceStatus = (conference: Conference, status: string) => runAction(async () => {
    await authenticatedRequest("/api/editorial/conferences", {
      method: "PATCH", body: JSON.stringify({ conferenceId: conference.id, status }),
    });
  }, "Le statut de la conférence a été mis à jour.");

  const addJournalists = (conference: Conference) => runAction(async () => {
    await authenticatedRequest("/api/editorial/conferences", {
      method: "PATCH", body: JSON.stringify({ conferenceId: conference.id, addJournalists: true }),
    });
  }, "Les JRI manquants ont été inscrits comme attendus. Les présences existantes sont conservées.");

  const updateAttendance = (conference: Conference, participant: Participant, attendance: string) => runAction(async () => {
    await authenticatedRequest("/api/editorial/conferences", {
      method: "PATCH",
      body: JSON.stringify({ conferenceId: conference.id, profileId: participant.id, attendance }),
    });
  }, "La présence du participant a été enregistrée.");

  const createDecision = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    await runAction(async () => {
      await authenticatedRequest("/api/editorial/decisions", {
        method: "POST",
        body: JSON.stringify({
          conferenceId: decisionForm.conferenceId || null,
          eventId: decisionForm.eventId || null,
          watchItemId: decisionForm.watchItemId || null,
          decisionType: decisionForm.decisionType,
          rationale: decisionForm.rationale,
          assignedTo: decisionForm.assignedTo || null,
          dueAt: decisionForm.dueAt ? new Date(decisionForm.dueAt).toISOString() : null,
        }),
      });
      setDecisionFormOpen(false);
      setDecisionForm({ conferenceId: "", eventId: "", watchItemId: "", decisionType: "traiter", rationale: "", assignedTo: "", dueAt: "" });
    }, "La décision éditoriale a été enregistrée.");
  };

  const updateDecision = (decision: Decision, changes: Record<string, unknown>) => runAction(async () => {
    await authenticatedRequest("/api/editorial/decisions", {
      method: "PATCH", body: JSON.stringify({ decisionId: decision.id, ...changes }),
    });
  }, "La décision a été mise à jour.");

  const startMissionFromDecision = (decision: Decision) => {
    setEditionId("");setSubjectId("");
    setMissionForm({
      decisionId: decision.id,
      eventId: decision.event_id ?? "",
      title: decision.event_title ?? label(DECISION_TYPES, decision.decision_type),
      description: decision.rationale,
      location: "",
      priority: "normale",
      assignedTo: decision.assigned_to ?? "",
      startsAt: "",
      dueAt: decision.due_at ? localInputDate(new Date(decision.due_at)) : "",
    });
    setTab("missions");
    setMissionFormOpen(true);
  };

  const createMission = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if(editionId&&(!subjectId||!subjects.some(s=>s.id===subjectId))){setError("Choisissez une séquence de cette édition.");return;}
    await runAction(async () => {
      await authenticatedRequest("/api/editorial/missions", {
        method: "POST",
        body: JSON.stringify({
          subjectId: subjectId || null,
          decisionId: missionForm.decisionId || null,
          eventId: missionForm.eventId || null,
          title: missionForm.title,
          description: missionForm.description,
          location: missionForm.location,
          priority: missionForm.priority,
          assignedTo: missionForm.assignedTo || null,
          startsAt: missionForm.startsAt ? new Date(missionForm.startsAt).toISOString() : null,
          dueAt: missionForm.dueAt ? new Date(missionForm.dueAt).toISOString() : null,
        }),
      });
      setMissionFormOpen(false);setEditionId("");setSubjectId("");
      setMissionForm({ decisionId: "", eventId: "", title: "", description: "", location: "", priority: "normale", assignedTo: "", startsAt: "", dueAt: "" });
    }, "La mission a été créée.");
  };

  const updateMission = (mission: Mission, status: string) => runAction(async () => {
    await authenticatedRequest("/api/editorial/missions", {
      method: "PATCH", body: JSON.stringify({ missionId: mission.id, status }),
    });
  }, "Le statut de la mission a été mis à jour.");

  const createTask = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!taskMissionId) return;
    await runAction(async () => {
      await authenticatedRequest("/api/editorial/tasks", {
        method: "POST",
        body: JSON.stringify({
          missionId: taskMissionId,
          ...taskForm,
          assignedTo: taskForm.assignedTo || null,
          dueAt: taskForm.dueAt ? new Date(taskForm.dueAt).toISOString() : null,
        }),
      });
      setTaskMissionId(null);
      setTaskForm({ title: "", description: "", assignedTo: "", dueAt: "" });
    }, "La tâche a été ajoutée à la mission.");
  };

  const updateTask = (task: EditorialTask, status: string) => runAction(async () => {
    await authenticatedRequest("/api/editorial/tasks", {
      method: "PATCH", body: JSON.stringify({ taskId: task.id, status }),
    });
  }, "Le statut de la tâche a été mis à jour.");

  const activeDecisions = useMemo(() => data.decisions.filter((decision) => decision.status !== "executee" && decision.status !== "annulee").length, [data.decisions]);
  const activeMissions = useMemo(() => data.missions.filter((mission) => !["validee", "annulee", "cloturee"].includes(mission.status)).length, [data.missions]);

  return (
    <>
      <PageHeader
        eyebrow="Rédaction"
        title={tab==="missions"?"Missions et affectations":tab==="decisions"?"Décisions éditoriales":"Conférences de rédaction"}
        description={tab==="missions"?"Répartissez les sujets et suivez les échéances de chaque équipe.":tab==="decisions"?"Retrouvez les arbitrages de la rédaction et les suites à donner.":"Préparez l’ordre du jour et retrouvez les sujets discutés en conférence."}
        actions={<button type="button" onClick={()=>void load()} title="Actualiser" aria-label="Actualiser les conférences et missions" className="rounded-lg border px-2">
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 11a8 8 0 1 0-2 7M20 4v7h-7"/></svg> Actualiser
        </button>}
      />
      <div className="space-y-6 p-5 sm:p-8">
        {(error || notice) && <div role={error ? "alert" : "status"} className={`rounded-xl border px-4 py-3 text-sm ${error ? "border-red-200 bg-red-50 text-red-800" : "border-emerald-200 bg-emerald-50 text-emerald-800"}`}>{error || notice}</div>}

        <section className="grid gap-4 sm:grid-cols-3">
          <SummaryCard label="Conférences planifiées" value={data.conferences.filter((item) => item.status === "planifiee").length} />
          <SummaryCard label="Décisions à suivre" value={activeDecisions} />
          <SummaryCard label="Missions ouvertes" value={activeMissions} />
        </section>

        <nav aria-label="Espaces de gouvernance" className="flex flex-wrap gap-2 rounded-xl bg-slate-200/70 p-1">
          {([
            ["conferences", "Conférences"],
            ["decisions", "Décisions"],
            ["missions", "Missions"],
          ] as const).map(([key, text]) => <button key={key} type="button" onClick={() => setTab(key)} className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${tab === key ? "bg-white text-navy shadow-sm" : "text-slate-600 hover:text-navy"}`}>{text}</button>)}
        </nav>

        {tab === "conferences" && (
          <section className="overflow-hidden rounded-card border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
              <div><h2 className="text-lg font-bold text-navy">Conférences de rédaction</h2><p className="mt-1 text-sm text-slate-500">Ordre du jour issu des événements suivis, participants et compte rendu opérationnel.</p></div>
              {canManage && <button type="button" onClick={() => setConferenceFormOpen((open) => !open)} className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white">{conferenceFormOpen ? "Fermer" : "+ Planifier"}</button>}
            </div>
            {conferenceFormOpen && canManage && (
              <form onSubmit={createConference} className="grid gap-4 border-b border-slate-100 bg-slate-50/60 p-5 md:grid-cols-2">
                <label className={labelClass}>Intitulé
                  <input required maxLength={180} value={conferenceForm.title} onChange={(e) => setConferenceForm({ ...conferenceForm, title: e.target.value })} className={fieldClass} placeholder="Conférence générale du matin" />
                </label>
                <label className={labelClass}>Type
                  <select value={conferenceForm.conferenceType} onChange={(e) => { if (isEnumValue(CONFERENCE_TYPES, e.target.value)) setConferenceForm({ ...conferenceForm, conferenceType: e.target.value }); }} className={fieldClass}>{CONFERENCE_TYPES.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}</select>
                </label>
                <label className={labelClass}>Date et heure
                  <input required type="datetime-local" value={conferenceForm.startsAt} onChange={(e) => setConferenceForm({ ...conferenceForm, startsAt: e.target.value })} className={fieldClass} />
                </label>
                <label className={labelClass}>Modérateur
                  <select value={conferenceForm.moderatorId} onChange={(e) => setConferenceForm({ ...conferenceForm, moderatorId: e.target.value })} className={fieldClass}><option value="">Moi-même</option>{data.users.map((user) => <option key={user.id} value={user.id}>{user.nom}</option>)}</select>
                </label>
                <label className={`${labelClass} md:col-span-2`}>Ordre du jour / notes
                  <textarea rows={2} maxLength={4000} value={conferenceForm.description} onChange={(e) => setConferenceForm({ ...conferenceForm, description: e.target.value })} className={fieldClass} />
                </label>
                <fieldset className="space-y-2 md:col-span-2"><legend className={labelClass}>Événements à examiner</legend><div className="flex max-h-36 flex-wrap gap-2 overflow-y-auto">{data.events.map((event) => <label key={event.id} className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"><input type="checkbox" checked={conferenceForm.eventIds.includes(event.id)} onChange={() => setConferenceForm((current) => ({ ...current, eventIds: current.eventIds.includes(event.id) ? current.eventIds.filter((id) => id !== event.id) : [...current.eventIds, event.id] }))} />{event.title}</label>)}{!data.events.length && <p className="text-xs text-slate-500">Aucun événement à inscrire à l’ordre du jour.</p>}</div></fieldset>
                <fieldset className="space-y-2 md:col-span-2"><legend className={labelClass}>Participants</legend>{conferenceForm.conferenceType==="generale"&&<p className="text-xs text-slate-600">Les journalistes et correspondants actifs sont inscrits automatiquement comme attendus.</p>}<div className="flex max-h-36 flex-wrap gap-2 overflow-y-auto">{data.users.map((user) => <label key={user.id} className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"><input type="checkbox" checked={conferenceForm.participantIds.includes(user.id)||(conferenceForm.conferenceType==="generale"&&isConferenceJournalist(user.roleMetiers,user.roleMetier))} disabled={conferenceForm.conferenceType==="generale"&&isConferenceJournalist(user.roleMetiers,user.roleMetier)} onChange={() => setConferenceForm((current) => ({ ...current, participantIds: current.participantIds.includes(user.id) ? current.participantIds.filter((id) => id !== user.id) : [...current.participantIds, user.id] }))} />{user.nom}</label>)}</div></fieldset>
                <div className="flex justify-end md:col-span-2"><button type="submit" disabled={saving} className="rounded-lg bg-navy px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{saving ? "Planification…" : "Planifier la conférence"}</button></div>
              </form>
            )}
            {loading ? <p className="p-8 text-center text-sm text-slate-500">Chargement des conférences…</p> : !data.conferences.length ? <p className="p-8 text-center text-sm text-slate-500">Aucune conférence planifiée.</p> : <ul className="divide-y divide-slate-100">{data.conferences.map((conference) => <li key={conference.id} className="p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3"><div><div className="flex flex-wrap items-center gap-2"><h3 className="text-base font-bold text-navy">{conference.title}</h3><span className="rounded-full bg-blue-50 px-2.5 py-1 text-[10px] font-semibold text-blue-800">{label(CONFERENCE_TYPES, conference.conference_type)}</span><span className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-semibold text-slate-700">{label(CONFERENCE_STATUSES, conference.status)}</span></div><p className="mt-1 text-sm text-slate-500">{formatDate(conference.starts_at)} · Modération : {conference.moderator_name ?? "Non attribuée"}</p>{conference.description && <p className="mt-2 whitespace-pre-wrap text-sm text-slate-600">{conference.description}</p>}</div>
                {canManage && <select aria-label={`Statut de ${conference.title}`} disabled={saving} value={conference.status} onChange={(e) => { if (isEnumValue(CONFERENCE_STATUSES, e.target.value)) void updateConferenceStatus(conference, e.target.value); }} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs">{CONFERENCE_STATUSES.map((status) => <option key={status.value} value={status.value}>{status.label}</option>)}</select>}
              </div>
              <div className="mt-4 grid gap-4 lg:grid-cols-2">
                <div><h4 className="text-xs font-bold uppercase tracking-wide text-slate-500">Ordre du jour</h4>{conference.events.length ? <ul className="mt-2 space-y-1">{conference.events.map((event) => <li key={event.id} className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-navy">{event.title}</li>)}</ul> : <p className="mt-2 text-sm text-slate-400">Aucun événement rattaché.</p>}</div>
                <div><h4 className="text-xs font-bold uppercase tracking-wide text-slate-500">Participants ({conference.participants.length})</h4>{conference.participants.length ? <ul className="mt-2 flex flex-wrap gap-2">{conference.participants.map((participant) => <li key={participant.id} className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs"><span className="font-semibold text-navy">{participant.nom}</span>{participant.attendance==="present"&&<span className="text-slate-500">{participant.present_at?new Intl.DateTimeFormat("fr-FR",{timeZone:"Africa/Libreville",hour:"2-digit",minute:"2-digit",second:"2-digit"}).format(new Date(participant.present_at)):"Heure non enregistrée"}</span>}{canManage ? <select aria-label={`Présence de ${participant.nom}`} value={participant.attendance} disabled={saving} onChange={(e) => void updateAttendance(conference, participant, e.target.value)} className="rounded border border-slate-200 bg-white px-1.5 py-1"><option value="invite">Attendu</option><option value="confirme">Confirmé</option><option value="present">Présent</option><option value="absent">Absent</option><option value="excuse">Excusé</option></select> : <span className="text-slate-500">{ATTENDANCE_LABELS[participant.attendance]??participant.attendance}</span>}</li>)}</ul> : <p className="mt-2 text-sm text-slate-400">Aucun participant inscrit.</p>}</div>
              </div>
              {canManage&&["planifiee","ouverte","en_cours"].includes(conference.status)&&data.users.some(user=>isConferenceJournalist(user.roleMetiers,user.roleMetier)&&!conference.participants.some(p=>p.id===user.id))&&<button type="button" disabled={saving} onClick={()=>void addJournalists(conference)} className="mt-3 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm font-semibold text-blue-800 transition hover:bg-blue-100 disabled:opacity-50">Ajouter les JRI manquants</button>}
              <ConferenceProposals id={conference.id} status={conference.status} participants={conference.participants} users={data.users} manager={canManage} userId={currentUserId??null}/>
            </li>)}</ul>}
          </section>
        )}

        {tab === "decisions" && (
          <section className="overflow-hidden rounded-card border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4"><div><h2 className="text-lg font-bold text-navy">Décisions éditoriales</h2><p className="mt-1 text-sm text-slate-500">Chaque arbitrage reste lié à son événement et à la conférence où il a été pris.</p></div>{canManage && <button type="button" onClick={() => setDecisionFormOpen((open) => !open)} className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white">{decisionFormOpen ? "Fermer" : "+ Formaliser une décision"}</button>}</div>
            {decisionFormOpen && canManage && <form onSubmit={createDecision} className="grid gap-4 border-b border-slate-100 bg-slate-50/60 p-5 md:grid-cols-2">
              <label className={labelClass}>Événement éditorial
                <select value={decisionForm.eventId} onChange={(e) => setDecisionForm({ ...decisionForm, eventId: e.target.value })} className={fieldClass}><option value="">Sélectionner un événement…</option>{data.events.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select>
              </label>
              <label className={labelClass}>Conférence
                <select value={decisionForm.conferenceId} onChange={(e) => setDecisionForm({ ...decisionForm, conferenceId: e.target.value })} className={fieldClass}><option value="">Décision hors conférence</option>{data.conferences.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select>
              </label>
              <label className={labelClass}>Décision
                <select value={decisionForm.decisionType} onChange={(e) => { if (isEnumValue(DECISION_TYPES, e.target.value)) setDecisionForm({ ...decisionForm, decisionType: e.target.value }); }} className={fieldClass}>{DECISION_TYPES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select>
              </label>
              <label className={labelClass}>Responsable d’exécution
                <select value={decisionForm.assignedTo} onChange={(e) => setDecisionForm({ ...decisionForm, assignedTo: e.target.value })} className={fieldClass}><option value="">À affecter</option>{data.users.map((user) => <option key={user.id} value={user.id}>{user.nom}</option>)}</select>
              </label>
              <label className={`${labelClass} md:col-span-2`}>Justification / consigne
                <textarea rows={3} maxLength={3000} value={decisionForm.rationale} onChange={(e) => setDecisionForm({ ...decisionForm, rationale: e.target.value })} className={fieldClass} placeholder="Pourquoi cette décision et quel résultat est attendu ?" />
              </label>
              <label className={labelClass}>Échéance
                <input type="datetime-local" value={decisionForm.dueAt} onChange={(e) => setDecisionForm({ ...decisionForm, dueAt: e.target.value })} className={fieldClass} />
              </label>
              <div className="flex items-end justify-end"><button type="submit" disabled={saving || (!decisionForm.eventId && !decisionForm.watchItemId)} className="rounded-lg bg-navy px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50">Enregistrer la décision</button></div>
            </form>}
            {loading ? <p className="p-8 text-center text-sm text-slate-500">Chargement des décisions…</p> : !data.decisions.length ? <p className="p-8 text-center text-sm text-slate-500">Aucune décision formalisée.</p> : <ul className="divide-y divide-slate-100">{data.decisions.map((decision) => <li key={decision.id} className="flex flex-col gap-3 p-5 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h3 className="font-bold text-navy">{label(DECISION_TYPES, decision.decision_type)}</h3><span className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-semibold text-slate-700">{label(DECISION_STATUSES, decision.status)}</span></div><p className="mt-1 text-sm text-slate-600">{decision.event_title ?? "Élément de veille"}{decision.rationale ? ` · ${decision.rationale}` : ""}</p><p className="mt-1 text-xs text-slate-400">Responsable : {decision.assignee_name ?? "À affecter"} · {formatDate(decision.due_at)}</p>{decision.mission_id && <p className="mt-1 text-xs font-semibold text-emerald-700">Mission créée</p>}</div>
              <div className="flex shrink-0 flex-wrap gap-2">{canManage && <select aria-label={`Statut de décision ${decision.id}`} disabled={saving} value={decision.status} onChange={(e) => { if (isEnumValue(DECISION_STATUSES, e.target.value)) void updateDecision(decision, { status: e.target.value }); }} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs">{DECISION_STATUSES.map((status) => <option key={status.value} value={status.value}>{status.label}</option>)}</select>}{canManage && !decision.mission_id && decision.status !== "annulee" && <button type="button" onClick={() => startMissionFromDecision(decision)} className="rounded-lg bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-800">Créer une mission</button>}</div>
            </li>)}</ul>}
          </section>
        )}

        {tab === "missions" && (
          <section className="overflow-hidden rounded-card border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4"><div><h2 className="text-lg font-bold text-navy">Missions de rédaction</h2><p className="mt-1 text-sm text-slate-500">Responsable, priorité, échéance et résultat attendu.</p></div>{canManage && <button type="button" onClick={() => { setEditionId("");setSubjectId("");setMissionForm({ decisionId: "", eventId: "", title: "", description: "", location: "", priority: "normale", assignedTo: "", startsAt: "", dueAt: "" }); setMissionFormOpen((open) => !open); }} className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white">{missionFormOpen ? "Fermer" : "+ Nouvelle mission"}</button>}</div>
            {missionFormOpen && canManage && <form onSubmit={createMission} className="grid gap-4 border-b border-slate-100 bg-slate-50/60 p-5 md:grid-cols-2">
              <label className={labelClass}>Édition liée (facultative)<select className={fieldClass} value={editionId} onChange={e=>setEditionId(e.target.value)}><option value="">Mission indépendante</option>{editions.map(e=><option key={e.id} value={e.id}>{e.air_date} · {e.name}</option>)}</select></label>
              {editionId&&<label className={labelClass}>Reportage ou duplex<select required className={fieldClass} value={subjectId} disabled={optionsLoading} onChange={e=>{const id=e.target.value;setSubjectId(id);const s=subjects.find(v=>v.id===id);if(s)setMissionForm(f=>({...f,title:f.title||s.title.slice(0,180),description:f.description||s.angle,assignedTo:s.accountId&&data.users.some(u=>u.id===s.accountId)?s.accountId:f.assignedTo,eventId:f.eventId||s.editorial_event_id||""}))}}><option value="">{optionsLoading?"Chargement…":"Choisir une séquence"}</option>{subjects.map(s=><option key={s.id} value={s.id}>{s.title} · {s.responsible_name||"Sans responsable"}</option>)}</select>{subjectId&&subjects.find(s=>s.id===subjectId)?.responsible_name&&!subjects.find(s=>s.id===subjectId)?.accountId&&<small className="block text-amber-700">Le responsable de la séquence n’a pas encore de compte associé. Affectez la mission après liaison du compte.</small>}</label>}
              <label className={`${labelClass} md:col-span-2`}>Mission
                <input required maxLength={180} value={missionForm.title} onChange={(e) => setMissionForm({ ...missionForm, title: e.target.value })} className={fieldClass} placeholder="Réaliser un reportage…" />
              </label>
              <label className={`${labelClass} md:col-span-2`}>Consignes et livrable attendu
                <textarea rows={3} maxLength={4000} value={missionForm.description} onChange={(e) => setMissionForm({ ...missionForm, description: e.target.value })} className={fieldClass} />
              </label>
              <label className={labelClass}>Événement associé
                <select value={missionForm.eventId} onChange={(e) => setMissionForm({ ...missionForm, eventId: e.target.value })} disabled={!!missionForm.decisionId} className={fieldClass}><option value="">Aucun événement</option>{data.events.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select>
              </label>
              <label className={labelClass}>Responsable
                <select value={missionForm.assignedTo} onChange={(e) => setMissionForm({ ...missionForm, assignedTo: e.target.value })} className={fieldClass}><option value="">À affecter</option>{data.users.map((user) => <option key={user.id} value={user.id}>{user.nom}</option>)}</select>
              </label>
              <label className={labelClass}>Lieu
                <input maxLength={180} value={missionForm.location} onChange={(e) => setMissionForm({ ...missionForm, location: e.target.value })} className={fieldClass} />
              </label>
              <label className={labelClass}>Priorité
                <select value={missionForm.priority} onChange={(e) => { if (isEnumValue(MISSION_PRIORITIES, e.target.value)) setMissionForm({ ...missionForm, priority: e.target.value }); }} className={fieldClass}>{MISSION_PRIORITIES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select>
              </label>
              <label className={labelClass}>Début prévu
                <input type="datetime-local" value={missionForm.startsAt} onChange={(e) => setMissionForm({ ...missionForm, startsAt: e.target.value })} className={fieldClass} />
              </label>
              <label className={labelClass}>Échéance
                <input type="datetime-local" value={missionForm.dueAt} onChange={(e) => setMissionForm({ ...missionForm, dueAt: e.target.value })} className={fieldClass} />
              </label>
              <div className="flex items-end justify-end md:col-span-2"><button type="submit" disabled={saving} className="rounded-lg bg-navy px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50">Créer la mission</button></div>
            </form>}
            {loading ? <p className="p-8 text-center text-sm text-slate-500">Chargement des missions…</p> : !data.missions.length ? <p className="p-8 text-center text-sm text-slate-500">Aucune mission créée.</p> : <ul className="divide-y divide-slate-100">{data.missions.map((mission) => {
              const missionTasks = data.tasks.filter((task) => task.mission_id === mission.id);
              return <li key={mission.id} className="p-5 sm:p-6">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div><div className="flex flex-wrap items-center gap-2"><h3 className="font-bold text-navy">{mission.title}</h3><span className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-semibold text-slate-700">{label(MISSION_STATUSES, mission.status)}</span><span className="text-xs text-slate-500">Priorité {label(MISSION_PRIORITIES, mission.priority)}</span></div>{mission.subject_title&&mission.conductor_id&&<Link href={"/production/conducteurs/"+encodeURIComponent(mission.conductor_id)} className="text-sm font-semibold text-blue-700 underline">Séquence : {mission.subject_title}</Link>}{typeof mission.archive_count==="number"&&mission.archive_count>0&&<p className="text-xs text-slate-500">{mission.archive_count} archive(s) liée(s) à la séquence</p>}{mission.description && <p className="mt-1 whitespace-pre-wrap text-sm text-slate-600">{mission.description}</p>}<p className="mt-1 text-xs text-slate-400">{mission.event_title ? `Événement : ${mission.event_title} · ` : ""}Responsable : {mission.assignee_name ?? "À affecter"} · Échéance : {formatDate(mission.due_at)}{mission.location ? ` · ${mission.location}` : ""}</p></div>
                  <div className="flex gap-2">{canManage && <button type="button" onClick={() => { setTaskMissionId(mission.id); setTaskForm({ title: "", description: "", assignedTo: mission.assigned_to ?? "", dueAt: "" }); }} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-navy">+ Tâche</button>}{(canManage || mission.assigned_to === currentUserId) && <select aria-label={`Statut de ${mission.title}`} disabled={saving} value={mission.status} onChange={(e) => { if (isEnumValue(MISSION_STATUSES, e.target.value)) void updateMission(mission, e.target.value); }} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs">{MISSION_STATUSES.map((status) => <option key={status.value} value={status.value}>{label(MISSION_STATUSES, status.value)}</option>)}</select>}</div>
                </div>
                {(taskMissionId === mission.id && canManage) && <form onSubmit={createTask} className="mt-4 grid gap-3 rounded-xl border border-blue-100 bg-blue-50/40 p-4 md:grid-cols-2">
                  <label className={`${labelClass} md:col-span-2`}>Action à réaliser
                    <input required maxLength={180} value={taskForm.title} onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })} className={fieldClass} placeholder="Appeler l’invité, vérifier un chiffre…" />
                  </label>
                  <label className={labelClass}>Responsable
                    <select value={taskForm.assignedTo} onChange={(e) => setTaskForm({ ...taskForm, assignedTo: e.target.value })} className={fieldClass}><option value="">Utiliser le responsable de la mission</option>{data.users.map((user) => <option key={user.id} value={user.id}>{user.nom}</option>)}</select>
                  </label>
                  <label className={labelClass}>Échéance
                    <input type="datetime-local" value={taskForm.dueAt} onChange={(e) => setTaskForm({ ...taskForm, dueAt: e.target.value })} className={fieldClass} />
                  </label>
                  <label className={`${labelClass} md:col-span-2`}>Consignes
                    <textarea rows={2} maxLength={2000} value={taskForm.description} onChange={(e) => setTaskForm({ ...taskForm, description: e.target.value })} className={fieldClass} />
                  </label>
                  <div className="flex justify-end gap-2 md:col-span-2"><button type="button" onClick={() => setTaskMissionId(null)} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700">Annuler</button><button type="submit" disabled={saving} className="rounded-lg bg-navy px-4 py-2 text-xs font-semibold text-white">Créer la tâche</button></div>
                </form>}
                <div className="mt-4 border-t border-slate-100 pt-3">
                  <h4 className="text-xs font-bold uppercase tracking-wide text-slate-500">Tâches de la mission · {missionTasks.length}</h4>
                  {!missionTasks.length ? <p className="mt-2 text-xs text-slate-400">Aucune tâche détaillée pour cette mission.</p> : <ul className="mt-2 space-y-2">{missionTasks.map((task) => <li key={task.id} className="flex flex-col gap-2 rounded-lg bg-slate-50 px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
                    <div><div className="text-sm font-semibold text-navy">{task.title}</div>{task.description && <p className="mt-0.5 text-xs text-slate-600">{task.description}</p>}<p className="mt-1 text-[11px] text-slate-400">{task.assignee_name ?? "À affecter"} · {formatDate(task.due_at)}</p></div>
                    {(canManage || task.assigned_to === currentUserId) ? <select aria-label={`Statut de ${task.title}`} disabled={saving} value={task.status} onChange={(e) => { if (isEnumValue(TASK_STATUSES, e.target.value)) void updateTask(task, e.target.value); }} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs">{TASK_STATUSES.map((status) => <option key={status.value} value={status.value}>{label(TASK_STATUSES, status.value)}</option>)}</select> : <span className="rounded-full bg-white px-2.5 py-1 text-[10px] font-semibold text-slate-600">{label(TASK_STATUSES, task.status)}</span>}
                  </li>)}</ul>}
                </div>
              </li>;
            })}</ul>}
          </section>
        )}
      </div>
    </>
  );
}

function SummaryCard({ label: title, value }: { label: string; value: number }) {
  return <div className="rounded-card border border-slate-200 bg-white p-5 shadow-sm"><div className="text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</div><div className="mt-2 text-3xl font-black text-navy">{value}</div></div>;
}
