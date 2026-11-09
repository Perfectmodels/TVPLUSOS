"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { KpiCard } from "@/components/kpi-card";
import { PageHeader } from "@/components/page-header";
import { authenticatedRequest } from "@/lib/api-client";
import { canAccessProductionModule, type ProductionModule } from "@/lib/production";
import { NEWSROOM_STAGES, workDay, type NewsroomItem } from "@/lib/newsroom";
import { useNewsroomRealtime } from "@/lib/use-newsroom-realtime";
import { useTeamStore } from "@/lib/store";

type Mission = {
  id: string;
  title: string;
  description: string;
  location: string;
  priority: string;
  status: string;
  starts_at: string | null;
  due_at: string | null;
  event_title: string | null;
};

type Task = {
  id: string;
  title: string;
  description: string;
  status: string;
  due_at: string | null;
};

type ProductionSubject = {
  id: string;
  conductor_id: string;
  title: string;
  angle: string | null;
  workflow_state: string;
  script: string | null;
  updated_at: string;
  broadcast_at: string | null;
  conductor: { id: string; name: string; air_date: string } | null;
};

type DashboardData = {
  items: NewsroomItem[];
  missions: Mission[];
  tasks: Task[];
  productionSubjects: ProductionSubject[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNewsroomItem(value: unknown): value is NewsroomItem {
  return isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.title === "string" &&
    typeof value.kind === "string" &&
    typeof value.channel === "string" &&
    typeof value.work_date === "string" &&
    typeof value.stage === "string" &&
    typeof value.proposed_by === "string" &&
    typeof value.proposed_at === "string" &&
    (typeof value.assigned_to === "string" || value.assigned_to === null) &&
    (typeof value.conference_id === "string" || value.conference_id === null) &&
    (typeof value.conductor_id === "string" || value.conductor_id === null) &&
    typeof value.published_url === "string" &&
    (typeof value.published_at === "string" || value.published_at === null) &&
    typeof value.version === "number";
}

function isMission(value: unknown): value is Mission {
  return isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.title === "string" &&
    typeof value.description === "string" &&
    typeof value.location === "string" &&
    typeof value.priority === "string" &&
    typeof value.status === "string" &&
    (typeof value.starts_at === "string" || value.starts_at === null) &&
    (typeof value.due_at === "string" || value.due_at === null) &&
    (typeof value.event_title === "string" || value.event_title === null);
}

function isTask(value: unknown): value is Task {
  return isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.title === "string" &&
    typeof value.description === "string" &&
    typeof value.status === "string" &&
    (typeof value.due_at === "string" || value.due_at === null);
}

function isProductionSubject(value: unknown): value is ProductionSubject {
  return isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.conductor_id === "string" &&
    typeof value.title === "string" &&
    (typeof value.angle === "string" || value.angle === null) &&
    typeof value.workflow_state === "string" &&
    (typeof value.script === "string" || value.script === null) &&
    typeof value.updated_at === "string" &&
    (typeof value.broadcast_at === "string" || value.broadcast_at === null) &&
    (value.conductor === null ||
      (isRecord(value.conductor) &&
        typeof value.conductor.id === "string" &&
        typeof value.conductor.name === "string" &&
        typeof value.conductor.air_date === "string"));
}

function parseDashboard(newsroom: unknown, governance: unknown, production: unknown): DashboardData {
  if (
    !isRecord(newsroom) ||
    !Array.isArray(newsroom.items) ||
    !newsroom.items.every(isNewsroomItem) ||
    !isRecord(governance) ||
    !Array.isArray(governance.missions) ||
    !governance.missions.every(isMission) ||
    !Array.isArray(governance.tasks) ||
    !governance.tasks.every(isTask) ||
    !isRecord(production) ||
    !Array.isArray(production.subjects) ||
    !production.subjects.every(isProductionSubject)
  ) {
    throw new Error("Les données de vos missions et sujets sont invalides.");
  }
  return {
    items: newsroom.items,
    missions: governance.missions,
    tasks: governance.tasks,
    productionSubjects: production.subjects,
  };
}

const missionStatusLabels: Record<string, string> = {
  a_affecter: "À affecter",
  affectee: "Nouvelle mission",
  acceptee: "Acceptée",
  refusee: "Refusée",
  en_cours: "En cours",
  bloquee: "Bloquée",
  en_retard: "En retard",
  livree: "Livrée",
  a_corriger: "Correction demandée",
  validee: "Validée",
  annulee: "Annulée",
  cloturee: "Clôturée",
};

const kindLabels: Record<string, string> = {
  reportage: "Reportage",
  enquete: "Enquête",
  cabine: "Sujet cabine",
  article: "Article",
  reel: "Réel",
  no_comment: "No comment",
  sondage: "Sondage",
  ca_alors: "Ça alors",
  question_du_jour: "Question du jour",
  quiz: "Quiz",
};

const subjectWorkflowLabels: Record<string, string> = {
  a_ecrire: "À écrire",
  en_redaction: "En rédaction",
  terrain: "Terrain",
  montage: "Montage",
  validation: "En validation",
  livre: "Livré",
  diffuse: "Diffusé",
};

const journalistWorkflow = ["a_ecrire", "en_redaction", "terrain", "montage", "validation"];

function formatDue(value: string | null) {
  if (!value) return "Sans échéance";
  return new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

function isOverdue(value: string | null, status: string) {
  return value !== null && !["livree", "validee", "annulee", "cloturee"].includes(status) &&
    Date.parse(value) < Date.now();
}

export function JournalistDashboard() {
  const appRole = useTeamStore((state) => state.appRole);
  const roles = useTeamStore((state) => state.roleMetiers);
  const name = useTeamStore((state) => state.nomUtilisateur);
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const date = useMemo(() => workDay(), []);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [newsroom, governance, production] = await Promise.all([
        authenticatedRequest(`/api/editorial/newsroom?date=${encodeURIComponent(date)}`),
        authenticatedRequest("/api/editorial/governance"),
        authenticatedRequest("/api/production/my-subjects"),
      ]);
      const dashboard = parseDashboard(newsroom, governance, production);
      setData(dashboard);
      setDrafts((current) => Object.fromEntries(
        dashboard.productionSubjects.map((subject) => [
          subject.id,
          current[subject.id] ?? subject.script ?? "",
        ]),
      ));
    } catch (cause) {
      setData(null);
      setError(cause instanceof Error ? cause.message : "Impossible de charger votre espace de travail.");
    } finally {
      setLoading(false);
    }
  }, [date]);

  useEffect(() => {
    void refresh();
  }, [refresh]);
  useNewsroomRealtime(() => { void refresh(); });

  const missions = data?.missions ?? [];
  const tasks = data?.tasks ?? [];
  const productionSubjects = data?.productionSubjects ?? [];
  const newsroomItems = data?.items ?? [];
  const activeMissions = missions.filter((mission) =>
    !["livree", "validee", "annulee", "cloturee", "refusee"].includes(mission.status),
  );
  const activeTasks = tasks.filter((task) => task.status !== "terminee");
  const overdueMissions = activeMissions.filter((mission) => isOverdue(mission.due_at, mission.status));
  const overdueTasks = activeTasks.filter((task) => isOverdue(task.due_at, task.status));
  const activeReports = newsroomItems.filter((item) => item.stage !== "publie");
  const corrections = missions.filter((mission) => mission.status === "a_corriger");
  const completed = newsroomItems.filter((item) => item.stage === "publie").length +
    missions.filter((mission) => ["livree", "validee", "cloturee"].includes(mission.status)).length +
    tasks.filter((task) => task.status === "terminee").length;
  const priorities = [
    ...activeMissions.map((mission) => ({
      id: `mission-${mission.id}`,
      title: mission.title,
      description: mission.description || mission.location || mission.event_title || "Consulter les consignes de la mission.",
      status: missionStatusLabels[mission.status] ?? mission.status,
      due: mission.due_at,
      priority: mission.priority,
      href: "/redaction?tab=missions",
      overdue: isOverdue(mission.due_at, mission.status),
    })),
    ...activeTasks.map((task) => ({
      id: `task-${task.id}`,
      title: task.title,
      description: task.description || "Consulter les consignes de la tâche.",
      status: ({ a_faire: "À faire", en_cours: "En cours", bloquee: "Bloquée" } as Record<string, string>)[task.status] ?? task.status,
      due: task.due_at,
      priority: "",
      href: "/redaction?tab=missions",
      overdue: isOverdue(task.due_at, task.status),
    })),
    ...activeReports.map((item) => ({
      id: `item-${item.id}`,
      title: item.title,
      description: `${kindLabels[item.kind] ?? item.kind} · ${item.channel === "antenne" ? "Antenne" : "Digital"}`,
      status: NEWSROOM_STAGES.find((stage) => stage.value === item.stage)?.label ?? item.stage,
      due: null,
      priority: "",
      href: "/redaction/suivi",
      overdue: false,
    })),
  ].sort((left, right) => Number(right.overdue) - Number(left.overdue) ||
    Number(right.priority === "urgente") - Number(left.priority === "urgente") ||
    (left.due ? Date.parse(left.due) : Number.MAX_SAFE_INTEGER) -
      (right.due ? Date.parse(right.due) : Number.MAX_SAFE_INTEGER));

  const updateAssignment = async (type: "mission" | "task", id: string, title: string, status: string) => {
    setSavingId(id);
    setError(null);
    setNotice(null);
    try {
      await authenticatedRequest(`/api/editorial/${type === "mission" ? "missions" : "tasks"}`, {
        method: "PATCH",
        body: JSON.stringify({ [type === "mission" ? "missionId" : "taskId"]: id, status }),
      });
      setNotice(`${type === "mission" ? "Mission" : "Tâche"} mise à jour : ${title}`);
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Impossible de mettre à jour cette mission.");
    } finally {
      setSavingId(null);
    }
  };

  const updateProductionSubject = async (
    subject: ProductionSubject,
    changes: { script?: string; workflowState?: string },
  ) => {
    setSavingId(subject.id);
    setError(null);
    setNotice(null);
    try {
      await authenticatedRequest(`/api/production/subjects/${encodeURIComponent(subject.id)}`, {
        method: "PATCH",
        body: JSON.stringify(changes),
      });
      const savedScript = changes.script;
      if (savedScript !== undefined) setDrafts((current) => ({ ...current, [subject.id]: savedScript }));
      setNotice(changes.workflowState
        ? `Le sujet « ${subject.title} » a été transmis à l’étape suivante.`
        : `Le script de « ${subject.title} » a été enregistré.`);
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Impossible de mettre à jour ce sujet.");
    } finally {
      setSavingId(null);
    }
  };

  const toolOptions: { module: ProductionModule; href: string; label: string; description: string }[] = [
    { module: "newsroom", href: "/redaction/suivi", label: "Proposer un sujet", description: "Soumettre une proposition et suivre ses étapes." },
    { module: "editorial", href: "/veille", label: "Veille éditoriale", description: "Consulter les informations et sources autorisées." },
    { module: "tasks", href: "/redaction?tab=missions", label: "Mes missions", description: "Consulter les affectations et signaler un avancement." },
    { module: "timeline", href: "/production/edition", label: "Sujets de production", description: "Consulter les sujets et leur état de production." },
    { module: "cms", href: "/cms", label: "Rédaction numérique", description: "Préparer les contenus web autorisés." },
    { module: "archives", href: "/archives", label: "Archives", description: "Retrouver les contenus accessibles." },
    { module: "reports", href: "/rapports", label: "Mon activité", description: "Consulter les rapports disponibles." },
  ];
  const accessibleTools = toolOptions.filter((tool) => canAccessProductionModule(appRole, roles, tool.module));

  return (
    <>
      <PageHeader
        eyebrow="TV+A OS · Espace journaliste"
        title="Mes activités"
        description="Vos missions, reportages et échéances au même endroit."
        actions={
          <Link href="/redaction/suivi" className="inline-flex min-h-11 items-center justify-center rounded-xl bg-navy px-4 text-sm font-bold text-white hover:bg-blue-900">
            + Proposer un sujet
          </Link>
        }
      />
      <main className="space-y-6 p-4 sm:p-6 lg:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-navy">Bonjour {name || "Journaliste"}</p>
            <p className="mt-1 text-xs text-slate-500">Votre espace personnel · {new Intl.DateTimeFormat("fr-FR", { dateStyle: "long" }).format(new Date(`${date}T12:00:00`))}</p>
          </div>
          <button type="button" onClick={() => void refresh()} disabled={loading} className="min-h-10 rounded-lg border border-slate-200 bg-white px-4 text-sm font-semibold text-navy hover:bg-slate-50 disabled:opacity-50">
            {loading ? "Actualisation…" : "Actualiser"}
          </button>
        </div>

        {error && (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            <span>{error}</span>
            <button type="button" onClick={() => void refresh()} className="min-h-9 rounded-lg border border-red-300 bg-white px-3 font-semibold hover:bg-red-100">Réessayer</button>
          </div>
        )}
        {notice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">{notice}</p>}

        <section aria-label="Mes indicateurs" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <KpiCard label="Missions et tâches" value={loading ? "…" : data ? activeMissions.length + activeTasks.length : "—"} hint="Affectations non clôturées" />
          <KpiCard label="Sujets actifs" value={loading ? "…" : data ? activeReports.length : "—"} hint="Sujets proposés ou affectés" />
          <KpiCard label="Corrections demandées" value={loading ? "…" : data ? corrections.length : "—"} hint="Missions renvoyées pour reprise" tone={data && corrections.length ? "alerte" : "default"} />
          <KpiCard label="Éléments terminés" value={loading ? "…" : data ? completed : "—"} hint="Missions, tâches et sujets publiés" tone="live" />
        </section>

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-4 sm:px-5">
            <div>
              <h2 className="font-bold text-navy">Mes priorités</h2>
              <p className="mt-1 text-xs text-slate-500">Missions en retard ou urgentes en premier, puis sujets actifs.</p>
            </div>
            <Link href="/redaction?tab=missions" className="min-h-10 inline-flex items-center rounded-lg px-3 text-sm font-semibold text-blue-700 hover:bg-blue-50">Toutes mes missions →</Link>
          </div>
          {loading ? (
            <p role="status" className="p-8 text-center text-sm text-slate-500">Chargement de vos activités…</p>
          ) : !data || priorities.length === 0 ? (
            <div className="p-8 text-center">
              <p className="font-semibold text-navy">Aucune mission ou production active.</p>
              <p className="mt-1 text-sm text-slate-500">Vos nouvelles affectations et propositions apparaîtront ici.</p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {priorities.slice(0, 10).map((item) => {
                const missionId = item.id.startsWith("mission-") ? item.id.slice("mission-".length) : null;
                const mission = missionId ? missions.find((entry) => entry.id === missionId) : null;
                const taskId = item.id.startsWith("task-") ? item.id.slice("task-".length) : null;
                const task = taskId ? tasks.find((entry) => entry.id === taskId) : null;
                return (
                  <li key={item.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:px-5">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-semibold text-navy">{item.title}</h3>
                        <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${item.overdue ? "bg-red-50 text-red-800" : "bg-blue-50 text-blue-800"}`}>{item.status}</span>
                        {item.priority === "urgente" && <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-900">Urgente</span>}
                      </div>
                      <p className="mt-1 text-sm text-slate-600">{item.description}</p>
                      <p className={`mt-1 text-xs ${item.overdue ? "font-semibold text-red-700" : "text-slate-500"}`}>Échéance : {formatDue(item.due)}</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {mission?.status === "affectee" && (
                        <>
                          <button type="button" disabled={savingId === mission.id} onClick={() => void updateAssignment("mission", mission.id, mission.title, "acceptee")} className="min-h-10 rounded-lg bg-navy px-3 text-xs font-semibold text-white disabled:opacity-50">Accepter</button>
                          <button type="button" disabled={savingId === mission.id} onClick={() => void updateAssignment("mission", mission.id, mission.title, "refusee")} className="min-h-10 rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-700 disabled:opacity-50">Signaler un refus</button>
                        </>
                      )}
                      {mission?.status === "acceptee" && <button type="button" disabled={savingId === mission.id} onClick={() => void updateAssignment("mission", mission.id, mission.title, "en_cours")} className="min-h-10 rounded-lg bg-navy px-3 text-xs font-semibold text-white disabled:opacity-50">Démarrer</button>}
                      {mission?.status === "en_cours" && <button type="button" disabled={savingId === mission.id} onClick={() => void updateAssignment("mission", mission.id, mission.title, "livree")} className="min-h-10 rounded-lg bg-emerald-700 px-3 text-xs font-semibold text-white disabled:opacity-50">Transmettre</button>}
                      {mission?.status === "a_corriger" && <button type="button" disabled={savingId === mission.id} onClick={() => void updateAssignment("mission", mission.id, mission.title, "livree")} className="min-h-10 rounded-lg bg-navy px-3 text-xs font-semibold text-white disabled:opacity-50">Renvoyer après correction</button>}
                      {mission?.status === "en_cours" && <button type="button" disabled={savingId === mission.id} onClick={() => void updateAssignment("mission", mission.id, mission.title, "bloquee")} className="min-h-10 rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-700 disabled:opacity-50">Signaler un blocage</button>}
                      {mission?.status === "bloquee" && <button type="button" disabled={savingId === mission.id} onClick={() => void updateAssignment("mission", mission.id, mission.title, "en_cours")} className="min-h-10 rounded-lg bg-navy px-3 text-xs font-semibold text-white disabled:opacity-50">Reprendre</button>}
                      {task?.status === "a_faire" && <button type="button" disabled={savingId === task.id} onClick={() => void updateAssignment("task", task.id, task.title, "en_cours")} className="min-h-10 rounded-lg bg-navy px-3 text-xs font-semibold text-white disabled:opacity-50">Démarrer</button>}
                      {task?.status === "en_cours" && <button type="button" disabled={savingId === task.id} onClick={() => void updateAssignment("task", task.id, task.title, "terminee")} className="min-h-10 rounded-lg bg-emerald-700 px-3 text-xs font-semibold text-white disabled:opacity-50">Terminer</button>}
                      {task && ["a_faire", "en_cours"].includes(task.status) && <button type="button" disabled={savingId === task.id} onClick={() => void updateAssignment("task", task.id, task.title, "bloquee")} className="min-h-10 rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-700 disabled:opacity-50">Signaler un blocage</button>}
                      {task?.status === "bloquee" && <button type="button" disabled={savingId === task.id} onClick={() => void updateAssignment("task", task.id, task.title, "en_cours")} className="min-h-10 rounded-lg bg-navy px-3 text-xs font-semibold text-white disabled:opacity-50">Reprendre</button>}
                      <Link href={item.href} className="min-h-10 inline-flex items-center rounded-lg border border-slate-200 px-3 text-xs font-semibold text-blue-700 hover:bg-blue-50">Ouvrir</Link>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section aria-label="Mes sujets de production" className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 px-4 py-4 sm:px-5">
            <h2 className="font-bold text-navy">Mes sujets de production</h2>
            <p className="mt-1 text-xs text-slate-500">Sujets qui vous sont affectés, scripts et progression vers la validation éditoriale.</p>
          </div>
          {loading ? (
            <p role="status" className="p-8 text-center text-sm text-slate-500">Chargement de vos sujets…</p>
          ) : !data || productionSubjects.length === 0 ? (
            <div className="p-8 text-center">
              <p className="font-semibold text-navy">Aucun sujet de production ne vous est affecté.</p>
              <p className="mt-1 text-sm text-slate-500">Les reportages qui vous seront confiés par la rédaction apparaîtront ici.</p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {productionSubjects.map((subject) => {
                const stageIndex = journalistWorkflow.indexOf(subject.workflow_state);
                const canEditScript = stageIndex >= 0;
                const draft = drafts[subject.id] ?? subject.script ?? "";
                const savedScript = subject.script ?? "";
                const scriptChanged = draft !== savedScript;
                const nextStage = stageIndex >= 0 && stageIndex < journalistWorkflow.length - 1
                  ? journalistWorkflow[stageIndex + 1]
                  : null;
                return (
                  <li key={subject.id} className="space-y-3 p-4 sm:p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-semibold text-navy">{subject.title}</h3>
                          <span className="rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-800">
                            {subjectWorkflowLabels[subject.workflow_state] ?? subject.workflow_state}
                          </span>
                        </div>
                        <p className="mt-1 text-sm text-slate-600">
                          {subject.conductor ? `${subject.conductor.name} · ${subject.conductor.air_date}` : "Édition non renseignée"}
                          {subject.broadcast_at ? ` · Diffusion ${formatDue(subject.broadcast_at)}` : ""}
                        </p>
                        {subject.angle && <p className="mt-2 text-sm text-slate-700">{subject.angle}</p>}
                      </div>
                      <Link href="/production/edition" className="min-h-9 inline-flex items-center rounded-lg border border-slate-200 px-3 text-xs font-semibold text-blue-700 hover:bg-blue-50">
                        Voir la production
                      </Link>
                    </div>
                    <label htmlFor={`subject-script-${subject.id}`} className="block text-xs font-semibold text-slate-700">
                      Script du sujet
                    </label>
                    <textarea
                      id={`subject-script-${subject.id}`}
                      value={draft}
                      maxLength={12000}
                      readOnly={!canEditScript}
                      onChange={(event) => setDrafts((current) => ({ ...current, [subject.id]: event.target.value }))}
                      className="min-h-32 w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-800 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100 read-only:bg-slate-50"
                      placeholder={canEditScript ? "Rédigez le script de votre sujet…" : "Le script est en lecture seule pendant la validation éditoriale."}
                    />
                    <div className="flex flex-wrap gap-2">
                      {canEditScript && (
                        <button
                          type="button"
                          disabled={!scriptChanged || savingId === subject.id}
                          onClick={() => void updateProductionSubject(subject, { script: draft })}
                          className="min-h-10 rounded-lg border border-slate-300 px-3 text-xs font-semibold text-navy hover:bg-slate-50 disabled:opacity-50"
                        >
                          {savingId === subject.id ? "Enregistrement…" : "Enregistrer le script"}
                        </button>
                      )}
                      {nextStage && (
                        <button
                          type="button"
                          disabled={savingId === subject.id || (subject.workflow_state === "montage" && !draft.trim())}
                          onClick={() => void updateProductionSubject(subject, {
                            ...(scriptChanged ? { script: draft } : {}),
                            workflowState: nextStage,
                          })}
                          className="min-h-10 rounded-lg bg-navy px-3 text-xs font-semibold text-white hover:bg-blue-900 disabled:opacity-50"
                        >
                          Transmettre · {subjectWorkflowLabels[nextStage]}
                        </button>
                      )}
                    </div>
                    {subject.workflow_state === "validation" && (
                      <p className="text-xs text-slate-500">Le sujet est en validation éditoriale. Seule la rédaction peut le valider ou demander une correction.</p>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {overdueMissions.length + overdueTasks.length > 0 && (
          <section aria-label="Missions en retard" className="rounded-xl border border-red-200 bg-red-50 p-4">
            <h2 className="font-bold text-red-900">Échéances à vérifier · {overdueMissions.length + overdueTasks.length}</h2>
            <p className="mt-1 text-sm text-red-800">Ces missions ont dépassé leur échéance. Signalez un blocage ou contactez votre responsable depuis le suivi des missions.</p>
          </section>
        )}

        <section>
          <div className="mb-3 flex items-end justify-between gap-3">
            <div>
              <h2 className="font-bold text-navy">Accès terrain</h2>
              <p className="mt-1 text-xs text-slate-500">Outils accessibles selon vos fonctions.</p>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {accessibleTools.map((tool) => (
              <Link key={tool.module} href={tool.href} className="min-h-24 rounded-xl border border-slate-200 bg-white p-4 transition hover:border-blue-300 hover:bg-blue-50/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600">
                <span className="block font-semibold text-navy">{tool.label} <span aria-hidden="true">→</span></span>
                <span className="mt-1 block text-sm text-slate-600">{tool.description}</span>
              </Link>
            ))}
          </div>
        </section>

        <aside className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
          <h2 className="font-semibold text-navy">Terrain et connexion</h2>
          <p className="mt-1">Les propositions, missions et sujets sont enregistrés via le serveur lorsque la connexion est disponible. La synchronisation hors ligne sécurisée, la reprise des transferts volumineux et le dépôt de médias lié au reportage ne sont pas encore pris en charge dans cet espace.</p>
        </aside>
      </main>
    </>
  );
}
