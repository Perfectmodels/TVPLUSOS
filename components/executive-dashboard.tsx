"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ActivityChart } from "@/components/activity-chart";
import { KpiCard } from "@/components/kpi-card";
import { PageHeader } from "@/components/page-header";
import { authenticatedRequest } from "@/lib/api-client";
import { SUBJECT_WORKFLOW } from "@/lib/production";
import { workDay } from "@/lib/newsroom";
import { useTeamStore } from "@/lib/store";
import { useNewsroomRealtime } from "@/lib/use-newsroom-realtime";
import type { WorkflowStatus } from "@/lib/workspaces";

type ScheduleEntry = {
  id: string;
  title: string;
  conductor_name: string;
  show_name: string;
  workflow_state: string;
  broadcast_at: string | null;
  duration_seconds: number;
  jri_name: string | null;
};

type ProductionSnapshot = {
  conductorsCount: number;
  subjectsCount: number;
  alertCount: number;
  schedule: ScheduleEntry[];
};

type Decision = {
  id: string;
  title: string;
  description: string;
  status: WorkflowStatus;
  due_at: string | null;
  assignee_name: string | null;
  created_at: string;
};

type DashboardData = {
  production: ProductionSnapshot;
  decisions: Decision[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isScheduleEntry(value: unknown): value is ScheduleEntry {
  return isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.title === "string" &&
    typeof value.conductor_name === "string" &&
    typeof value.show_name === "string" &&
    typeof value.workflow_state === "string" &&
    (typeof value.broadcast_at === "string" || value.broadcast_at === null) &&
    typeof value.duration_seconds === "number" &&
    (typeof value.jri_name === "string" || value.jri_name === null);
}

function isDecision(value: unknown): value is Decision {
  return isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.title === "string" &&
    typeof value.description === "string" &&
    (value.status === "a_faire" || value.status === "en_cours" || value.status === "bloque" || value.status === "termine") &&
    (typeof value.due_at === "string" || value.due_at === null) &&
    (typeof value.assignee_name === "string" || value.assignee_name === null) &&
    typeof value.created_at === "string";
}

function parseProduction(value: unknown): ProductionSnapshot {
  if (
    !isRecord(value) ||
    typeof value.conductorsCount !== "number" ||
    typeof value.subjectsCount !== "number" ||
    typeof value.alertCount !== "number" ||
    !Array.isArray(value.schedule) ||
    !value.schedule.every(isScheduleEntry)
  ) {
    throw new Error("Les données de production reçues sont invalides.");
  }
  return {
    conductorsCount: value.conductorsCount,
    subjectsCount: value.subjectsCount,
    alertCount: value.alertCount,
    schedule: value.schedule,
  };
}

function parseDecisions(value: unknown): Decision[] {
  if (!isRecord(value) || !Array.isArray(value.items) || !value.items.every(isDecision)) {
    throw new Error("Les données du centre des décisions reçues sont invalides.");
  }
  return value.items;
}

const statusLabels: Record<WorkflowStatus, string> = {
  a_faire: "À suivre",
  en_cours: "En cours",
  bloque: "Bloquée",
  termine: "Clôturée",
};

function timeLabel(value: string | null) {
  return value
    ? new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit" }).format(new Date(value))
    : "Horaire à confirmer";
}

export function ExecutiveDashboard() {
  const name = useTeamStore((state) => state.nomUtilisateur);
  const [date, setDate] = useState(workDay);
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [productionPayload, decisionsPayload] = await Promise.all([
        authenticatedRequest(`/api/production/overview?date=${encodeURIComponent(date)}`),
        authenticatedRequest("/api/workspaces/president_directeur_general/items?offset=0"),
      ]);
      const production = parseProduction(productionPayload);
      const decisions = parseDecisions(decisionsPayload);
      setData({ production, decisions });
    } catch (loadError) {
      setData(null);
      setError(loadError instanceof Error ? loadError.message : "Impossible de charger la vue exécutive.");
    } finally {
      setLoading(false);
    }
  }, [date]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);
  useNewsroomRealtime(() => { void loadDashboard(); });

  const openDecisions = useMemo(
    () => (data?.decisions ?? []).filter((decision) => decision.status !== "termine"),
    [data?.decisions],
  );
  const overdueDecisions = openDecisions.filter(
    (decision) => decision.due_at !== null && new Date(decision.due_at).getTime() < Date.now(),
  );
  const showCount = data ? new Set(data.production.schedule.map((entry) => entry.show_name)).size : null;
  const overdueTone = !data ? "default" : overdueDecisions.length ? "alerte" : "live";
  let alertValueClass = "text-slate-500";
  if (data) alertValueClass = data.production.alertCount > 0 ? "text-amber-700" : "text-emerald-700";
  const pipelineValues = data ? SUBJECT_WORKFLOW.map((stage) => ({
    label: stage.label,
    value: data.production.schedule.filter((entry) => entry.workflow_state === stage.value).length,
    color: stage.value === "diffuse" ? "bg-emerald-600" : "bg-blue-600",
  })) : [];
  const upcoming = (data?.production.schedule ?? [])
    .slice()
    .sort((left, right) => (left.broadcast_at ?? "").localeCompare(right.broadcast_at ?? ""))
    .slice(0, 6);

  return (
    <>
      <PageHeader
        eyebrow="TV+ Afrique · Direction générale"
        title="Vue exécutive"
        description="Supervision stratégique de la production, de l’antenne et des décisions en cours."
        actions={
          <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700">
            <span className="sr-only">Date de supervision</span>
            <input
              type="date"
              value={date}
              onChange={(event) => {
                if (event.target.value) setDate(event.target.value);
              }}
              className="min-h-8 bg-transparent outline-none"
            />
          </label>
        }
      />
      <div className="space-y-7 p-5 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-navy">Bonjour {name || "à la Direction générale"}</p>
            <p className="mt-1 text-xs text-slate-500">
              Données réelles du {new Intl.DateTimeFormat("fr-FR", { dateStyle: "long" }).format(new Date(`${date}T12:00:00`))}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadDashboard()}
            disabled={loading}
            className="min-h-10 rounded-lg border border-slate-200 bg-white px-4 text-sm font-semibold text-navy hover:bg-slate-50 disabled:opacity-50"
          >
            {loading ? "Actualisation…" : "Actualiser"}
          </button>
        </div>

        {error && (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            <span>{error}</span>
            <button type="button" onClick={() => void loadDashboard()} className="rounded-lg border border-red-300 bg-white px-3 py-2 font-semibold hover:bg-red-100">
              Réessayer
            </button>
          </div>
        )}

        <section aria-label="Indicateurs exécutifs" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard label="Sujets planifiés" value={loading ? "…" : data?.production.subjectsCount ?? "—"} hint={data ? "Séquences des conducteurs du jour" : "Données indisponibles"} />
          <KpiCard label="Émissions du jour" value={loading ? "…" : showCount ?? "—"} hint={data ? `${data.production.conductorsCount} conducteur(s) actif(s)` : "Données indisponibles"} />
          <KpiCard label="Décisions en attente" value={loading ? "…" : data ? openDecisions.length : "—"} hint="Orientations à suivre ou en cours" />
          <KpiCard
            label="Décisions en retard"
            value={loading ? "…" : data ? overdueDecisions.length : "—"}
            hint="Décisions dont l’échéance est dépassée"
            tone={overdueTone}
          />
        </section>

        <div className="grid gap-6 xl:grid-cols-[1.2fr_0.8fr]">
          <section className="min-w-0">
            {loading ? (
              <div role="status" className="rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-500">Chargement du suivi de production…</div>
            ) : data ? (
              <ActivityChart
                title="Suivi de la production"
                description="Répartition des sujets planifiés pour la date sélectionnée, par étape enregistrée."
                values={pipelineValues}
              />
            ) : (
              <div className="rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-500">Suivi de production indisponible.</div>
            )}
          </section>
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-bold text-navy">Centre des décisions</h2>
                <p className="mt-1 text-sm text-slate-500">Orientations stratégiques et suivi des responsables.</p>
              </div>
              <Link href="/roles/president_directeur_general" className="shrink-0 rounded-lg px-3 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-50">
                Ouvrir →
              </Link>
            </div>
            {loading ? (
              <p role="status" className="py-10 text-center text-sm text-slate-500">Chargement des décisions…</p>
            ) : error ? (
              <p className="py-10 text-center text-sm text-slate-500">Centre des décisions indisponible.</p>
            ) : openDecisions.length ? (
              <ul className="mt-4 divide-y divide-slate-100">
                {openDecisions.slice(0, 5).map((decision) => (
                  <li key={decision.id} className="py-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-semibold text-navy">{decision.title}</h3>
                      <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${decision.status === "bloque" ? "bg-amber-50 text-amber-800" : "bg-blue-50 text-blue-700"}`}>
                        {statusLabels[decision.status]}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-sm text-slate-600">{decision.description || "Aucun détail renseigné."}</p>
                    <p className="mt-2 text-xs text-slate-500">
                      Responsable : {decision.assignee_name ?? "Non affecté"}
                      {decision.due_at ? ` · Échéance ${new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(decision.due_at))}` : ""}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="py-10 text-center text-sm text-slate-500">Aucune décision ouverte dans cet espace.</p>
            )}
          </section>
        </div>

        <div className="grid gap-6 xl:grid-cols-[1.2fr_0.8fr]">
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
              <div>
                <h2 className="font-bold text-navy">Émissions et programmation</h2>
                <p className="mt-1 text-xs text-slate-500">Consultation des éléments d’antenne, sans commandes de régie.</p>
              </div>
              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">{loading ? "…" : showCount ?? "—"} émission(s)</span>
            </div>
            {loading ? (
              <p role="status" className="p-8 text-center text-sm text-slate-500">Chargement du programme…</p>
            ) : error ? (
              <p className="p-8 text-center text-sm text-slate-500">Programmation indisponible.</p>
            ) : upcoming.length ? (
              <ul className="divide-y divide-slate-100">
                {upcoming.map((entry) => (
                  <li key={entry.id} className="flex flex-wrap items-center gap-3 px-5 py-4">
                    <time className="w-20 shrink-0 text-sm font-bold tabular-nums text-navy">{timeLabel(entry.broadcast_at)}</time>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-navy">{entry.title}</p>
                      <p className="mt-1 text-xs text-slate-500">{entry.show_name || entry.conductor_name} · {entry.jri_name ?? "Responsable à confirmer"}</p>
                    </div>
                    <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-600">
                      {SUBJECT_WORKFLOW.find((stage) => stage.value === entry.workflow_state)?.label ?? entry.workflow_state}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="p-8 text-center text-sm text-slate-500">Aucune séquence planifiée pour cette date.</p>
            )}
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="font-bold text-navy">Qualité et incidents</h2>
            <p className="mt-1 text-sm text-slate-500">Alertes signalées pour la production et l’antenne.</p>
            <div className="mt-5 flex items-center gap-4">
              <span className={`text-4xl font-black tabular-nums ${alertValueClass}`}>
                {loading ? "…" : data ? data.production.alertCount : "—"}
              </span>
              <span className="text-sm text-slate-600">élément(s) nécessitant un suivi</span>
            </div>
            <p className="mt-4 border-t border-slate-100 pt-4 text-xs leading-5 text-slate-500">
              Le compteur inclut les alertes actives et les invitations d’antenne à suivre. Les actions de résolution restent réservées aux équipes habilitées.
            </p>
          </section>
        </div>

        <nav aria-label="Accès direction" className="flex flex-wrap gap-3">
          <Link href="/rapports" className="rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-navy hover:border-blue-300">
            Rapports et analyses →
          </Link>
          <Link href="/roles/president_directeur_general" className="rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-navy hover:border-blue-300">
            Décisions et orientations →
          </Link>
        </nav>
      </div>
    </>
  );
}
