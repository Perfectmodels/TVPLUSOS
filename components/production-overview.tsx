"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { KpiCard } from "@/components/kpi-card";
import { CentralIndicators } from "@/components/central-indicators";
import { ActivityChart } from "@/components/activity-chart";
import { authenticatedRequest } from "@/lib/api-client";
import { useNewsroomRealtime } from "@/lib/use-newsroom-realtime";
import { GUEST_STAGES, SUBJECT_WORKFLOW, canAccessProductionModule, type GuestStage } from "@/lib/production";
import { workDay } from "@/lib/newsroom";
import { useTeamStore } from "@/lib/store";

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

type GuestEntry = {
  id: string;
  name: string;
  email: string;
  show_name: string;
  air_date: string;
  stage: GuestStage;
  updated_at: string;
};

type ProductionAlert = {
  id: string;
  title: string;
  detail: string;
  severity: "attention" | "urgent";
  status: "active";
  created_at: string;
};

type Overview = {
  date: string;
  conductorsCount: number;
  subjectsCount: number;
  progress: number;
  guestCount: number;
  activeGuestCount: number;
  alertCount: number;
  schedule: ScheduleEntry[];
  guests: GuestEntry[];
  alerts: ProductionAlert[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isOverview(value: unknown): value is Overview {
  return (
    isRecord(value) &&
    typeof value.date === "string" &&
    typeof value.conductorsCount === "number" &&
    typeof value.subjectsCount === "number" &&
    typeof value.progress === "number" &&
    typeof value.guestCount === "number" &&
    typeof value.activeGuestCount === "number" &&
    typeof value.alertCount === "number" &&
    Array.isArray(value.schedule) &&
    Array.isArray(value.guests) &&
    Array.isArray(value.alerts) &&
    value.alerts.every(
      (alert) =>
        isRecord(alert) &&
        typeof alert.id === "string" &&
        typeof alert.title === "string" &&
        typeof alert.detail === "string" &&
        (alert.severity === "attention" || alert.severity === "urgent") &&
        alert.status === "active" &&
        typeof alert.created_at === "string",
    )
  );
}

const stageLabel = (stage: GuestStage) =>
  GUEST_STAGES.find((item) => item.value === stage)?.label ?? stage;

const timeLabel = (value: string | null) =>
  value
    ? new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit" }).format(
        new Date(value),
      )
    : "À planifier";

export function ProductionOverview({ title = "Tableau de bord" }: { title?: string }) {
  const userName = useTeamStore((state) => state.nomUtilisateur);
  const appRole = useTeamStore((state) => state.appRole);
  const roles = useTeamStore((state) => state.roleMetiers);
  const [date, setDate] = useState(workDay);
  const [search, setSearch] = useState("");
  const [overview, setOverview] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [alertOpen, setAlertOpen] = useState(false);
  const [alertTitle, setAlertTitle] = useState("");
  const [alertDetail, setAlertDetail] = useState("");
  const [alertSeverity, setAlertSeverity] = useState<"attention" | "urgent">("attention");
  const [alertSaving, setAlertSaving] = useState(false);
  const [scheduleFilter, setScheduleFilter] = useState<"all" | "direct" | "pending">("all");

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const payload = await authenticatedRequest(`/api/production/overview?date=${date}`);
      if (!isOverview(payload)) throw new Error("Les données du tableau de bord sont invalides.");
      setOverview(payload);
    } catch (loadError) {
      setOverview(null);
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Impossible de charger le tableau de bord.",
      );
    } finally {
      setLoading(false);
    }
  }, [date]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  useNewsroomRealtime(loadOverview);

  const query = search.trim().toLocaleLowerCase("fr");
  const visibleSchedule = useMemo(
    () =>
      (overview?.schedule ?? []).filter((entry) => {
        const matchesSearch =
          !query ||
          [entry.title, entry.conductor_name, entry.show_name, entry.jri_name ?? ""]
            .join(" ")
            .toLocaleLowerCase("fr")
            .includes(query);
        const matchesFilter =
          scheduleFilter === "all" ||
          (scheduleFilter === "direct" && entry.workflow_state === "diffuse") ||
          (scheduleFilter === "pending" && entry.workflow_state !== "diffuse");
        return matchesSearch && matchesFilter;
      }),
    [overview?.schedule, query, scheduleFilter],
  );
  const visibleGuests = (overview?.guests ?? []).filter((guest) =>
    [guest.name, guest.email, guest.show_name]
      .join(" ")
      .toLocaleLowerCase("fr")
      .includes(query),
  );

  const saveAlert = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAlertSaving(true);
    setError(null);
    setNotice(null);
    try {
      await authenticatedRequest("/api/production/alerts", {
        method: "POST",
        body: JSON.stringify({ title: alertTitle, detail: alertDetail, severity: alertSeverity }),
      });
      setAlertTitle("");
      setAlertDetail("");
      setAlertSeverity("attention");
      setAlertOpen(false);
      setNotice("L’alerte a été enregistrée.");
      await loadOverview();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Impossible d’enregistrer l’alerte.");
    } finally {
      setAlertSaving(false);
    }
  };

  const resolveAlert = async (alert: ProductionAlert) => {
    setError(null);
    setNotice(null);
    try {
      await authenticatedRequest(`/api/production/alerts/${encodeURIComponent(alert.id)}`, {
        method: "PATCH",
        body: JSON.stringify({ action: "resolve" }),
      });
      setNotice(`Alerte traitée : ${alert.title}`);
      await loadOverview();
    } catch (resolveError) {
      setError(resolveError instanceof Error ? resolveError.message : "Impossible de traiter l’alerte.");
    }
  };

  const initials = userName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toLocaleUpperCase("fr"))
    .join("");

  return (
    <div className="min-h-screen bg-slate-100/80">
      <header className="hidden md:sticky md:top-0 md:z-10 md:flex md:flex-wrap md:items-center md:gap-3 md:border-b md:border-slate-200 md:bg-white/95 md:px-8 md:py-4 md:shadow-sm md:backdrop-blur">
        <div className="min-w-52 flex-1">
          <h1 className="text-xl font-black text-navy sm:text-2xl">{title}</h1>
          <p className="text-xs text-slate-500 sm:text-sm">
            Supervision de la production et de la diffusion
          </p>
        </div>
        <label className="min-w-56 flex-1 md:max-w-sm">
          <span className="sr-only">Rechercher émissions, sujets, journalistes ou invités</span>
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Rechercher émissions, journalistes…"
            className="w-full rounded-full border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none transition focus:border-blue-400 focus:bg-white"
          />
        </label>
        <button
          type="button"
          onClick={() => document.getElementById("production-alerts")?.scrollIntoView({ behavior: "smooth" })}
          aria-label={`${overview?.alertCount ?? 0} alertes en attente`}
          className="relative rounded-xl p-2.5 text-slate-600 hover:bg-slate-100"
        >
          <span aria-hidden="true">♧</span>
          {!!overview?.alertCount && (
            <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-red-500" />
          )}
        </button>
        <label className="rounded-xl p-2 text-slate-600 hover:bg-slate-100">
          <span className="sr-only">Date du tableau de bord</span>
          <input
            type="date"
            value={date}
            onChange={(event) => { if (event.target.value) setDate(event.target.value); }}
            className="max-w-36 bg-transparent text-sm outline-none"
          />
        </label>
        <div className="flex items-center gap-2 border-l border-slate-200 pl-3">
          <div className="text-right">
            <div className="text-sm font-bold text-navy">{userName || "Utilisateur"}</div>
            <div className="text-[11px] text-emerald-700">En ligne</div>
          </div>
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-navy text-sm font-bold text-white">
            {initials || "TV"}
          </span>
        </div>
      </header>

      <main className="space-y-7 p-5 md:p-8">
        <h1 className="sr-only md:hidden">{title}</h1>
        <div className="flex flex-wrap items-center gap-2 md:hidden" role="group" aria-label="Filtres et alertes du tableau de bord">
          <label className="min-w-0 flex-[1_1_100%]">
            <span className="sr-only">Rechercher émissions, sujets, journalistes ou invités</span>
            <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Rechercher dans la production…" className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-navy" />
          </label>
          <label className="min-w-0 flex-1">
            <span className="sr-only">Date du tableau de bord</span>
            <input type="date" value={date} onChange={(event) => { if (event.target.value) setDate(event.target.value); }} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-navy" />
          </label>
          <button type="button" onClick={() => document.getElementById("production-alerts")?.scrollIntoView({ behavior: "smooth" })} className="min-h-11 shrink-0 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-navy">Alertes ({overview?.alertCount ?? 0})</button>
        </div>
        <section className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="break-anywhere text-2xl font-black tracking-tight text-navy sm:text-3xl">
              Bonjour {userName || "à l’équipe"} <span aria-hidden="true">👋</span>
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              Vue d’ensemble de la production du{" "}
              {new Intl.DateTimeFormat("fr-FR", { dateStyle: "long" }).format(new Date(`${date}T12:00:00`))}.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setAlertOpen(true)}
            className="rounded-xl bg-navy px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-blue-900"
          >
            Créer une alerte <span aria-hidden="true">→</span>
          </button>
        </section>

        {(error || notice) && (
          <div
            role={error ? "alert" : "status"}
            className={`rounded-xl border px-4 py-3 text-sm ${
              error
                ? "border-red-200 bg-red-50 text-red-800"
                : "border-emerald-200 bg-emerald-50 text-emerald-800"
            }`}
          >
            {error ?? notice}
          </div>
        )}

        <section aria-label="Indicateurs de production" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard
            label="Conducteurs"
            value={loading ? "…" : overview?.conductorsCount ?? "—"}
            hint={overview ? `${overview.subjectsCount} séquences planifiées` : "Données indisponibles"}
          />
          <KpiCard
            label="Invités actifs"
            value={loading ? "…" : overview?.activeGuestCount ?? "—"}
            hint={overview ? `${overview.guestCount} invités prévus` : "Données indisponibles"}
            tone="live"
          />
          <div className="rounded-card border border-slate-200 bg-white p-5 shadow-sm">
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Progression production
            </div>
            <div className="mt-2 text-3xl font-black text-navy">
              {loading ? "…" : overview ? `${overview.progress}%` : "—"}
            </div>
            <div
              role="progressbar"
              aria-valuenow={overview?.progress ?? 0}
              aria-valuemin={0}
              aria-valuemax={100}
              className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100"
            >
              <div
                className="h-full rounded-full bg-navy transition-all"
                style={{ width: `${overview?.progress ?? 0}%` }}
              />
            </div>
          </div>
          <KpiCard
            label="Alertes en attente"
            value={loading ? "…" : overview?.alertCount ?? "—"}
            hint="Invitations à confirmer ou invités en chemin"
            tone={overview?.alertCount ? "alerte" : "live"}
          />
        </section>

        <CentralIndicators />
        <section aria-label="Accès aux opérations" className="flex flex-wrap gap-3">
          {canAccessProductionModule(appRole, roles, "writing") && <Link href="/production/conducteurs" className="rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-navy">Gérer les émissions et sujets →</Link>}
          {canAccessProductionModule(appRole, roles, "cms") && <Link href="/cms" className="rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-navy">Créer et gérer les articles →</Link>}
          {canAccessProductionModule(appRole, roles, "tasks") && <Link href="/redaction" className="rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-navy">Conférences et affectations →</Link>}
        </section>
        {overview && !loading && <ActivityChart title="Avancement des sujets du jour" description={`Répartition des ${overview.subjectsCount} sujets du ${date}, selon leur dernière étape enregistrée.`} values={SUBJECT_WORKFLOW.map((stage) => ({ label: stage.label, value: overview.schedule.filter((entry) => entry.workflow_state === stage.value).length, color: stage.value === "diffuse" ? "bg-emerald-600" : "bg-blue-600" }))} />}

        <div className="grid gap-6 xl:grid-cols-[1.35fr_0.9fr]">
          <section className="overflow-hidden rounded-card border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
              <div>
                <h2 className="font-bold uppercase tracking-wide text-navy">Planning des émissions</h2>
                <p className="mt-1 text-xs text-slate-500">Séquences et passages à l’antenne</p>
              </div>
              <div className="flex gap-2">
                <select
                  aria-label="Filtrer le planning"
                  value={scheduleFilter}
                  onChange={(event) =>
                    setScheduleFilter(event.target.value as "all" | "direct" | "pending")
                  }
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                >
                  <option value="all">Tout le planning</option>
                  <option value="direct">Diffusées</option>
                  <option value="pending">À venir</option>
                </select>
                <button
                  type="button"
                  onClick={() => void loadOverview()}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-navy hover:bg-slate-50"
                >
                  Actualiser
                </button>
              </div>
            </div>
            {loading ? (
              <p className="p-8 text-center text-sm text-slate-500">Chargement du planning…</p>
            ) : visibleSchedule.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500">Aucune séquence prévue pour cette date.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px] text-left text-sm">
                  <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Heure</th>
                      <th className="px-4 py-3">Séquence</th>
                      <th className="px-4 py-3">Conducteur / JRI</th>
                      <th className="px-4 py-3">Durée</th>
                      <th className="px-4 py-3">Statut</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {visibleSchedule.map((entry) => (
                      <tr key={entry.id} className="hover:bg-slate-50">
                        <td className="whitespace-nowrap border-l-4 border-rec px-4 py-4 font-bold text-navy">
                          {timeLabel(entry.broadcast_at)}
                        </td>
                        <td className="px-4 py-4">
                          <div className="font-semibold text-navy">{entry.title}</div>
                          <div className="text-xs text-slate-500">{entry.show_name || "Émission à préciser"}</div>
                        </td>
                        <td className="px-4 py-4">
                          <div>{entry.conductor_name}</div>
                          <div className="text-xs text-slate-500">{entry.jri_name || "JRI non affecté"}</div>
                        </td>
                        <td className="whitespace-nowrap px-4 py-4 text-slate-600">
                          {Math.floor(entry.duration_seconds / 60)} min {entry.duration_seconds % 60
                            ? `${entry.duration_seconds % 60} s`
                            : ""}
                        </td>
                        <td className="px-4 py-4">
                          <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700">
                            {entry.workflow_state === "diffuse" ? "Diffusé" : "Préparation"}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section id="production-alerts" className="overflow-hidden rounded-card border border-slate-200 bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div>
                <h2 className="font-bold uppercase tracking-wide text-navy">Suivi intervenants</h2>
                <p className="mt-1 text-xs text-slate-500">Parcours des invités du jour</p>
              </div>
              <Link href="/production/invites" className="text-sm font-semibold text-blue-700 hover:underline">
                Voir tout
              </Link>
            </div>
            {loading ? (
              <p className="p-8 text-center text-sm text-slate-500">Chargement des invités…</p>
            ) : visibleGuests.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500">Aucun invité prévu à cette date.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {visibleGuests.slice(0, 8).map((guest) => (
                  <li key={guest.id} className="flex items-center justify-between gap-3 px-5 py-4">
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-navy">{guest.name}</div>
                      <div className="truncate text-xs text-slate-500">
                        {guest.show_name || guest.email}
                      </div>
                    </div>
                    <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700">
                      {stageLabel(guest.stage)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <section id="production-alerts" className="rounded-card border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <div>
              <h2 className="font-bold uppercase tracking-wide text-navy">Alertes en attente</h2>
              <p className="mt-1 text-xs text-slate-500">Incidents et points à traiter avant diffusion</p>
            </div>
            <span className="rounded-full bg-red-50 px-3 py-1 text-xs font-bold text-red-700">
              {overview?.alerts.length ?? 0}
            </span>
          </div>
          {!overview?.alerts.length ? (
            <p className="p-6 text-sm text-slate-500">Aucune alerte de production active.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {overview.alerts.map((alert) => (
                <li key={alert.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 font-semibold text-navy">
                      {alert.title}
                      <span className={`rounded-full px-2 py-0.5 text-[10px] ${
                        alert.severity === "urgent"
                          ? "bg-red-100 text-red-800"
                          : "bg-amber-50 text-amber-800"
                      }`}>
                        {alert.severity === "urgent" ? "Urgent" : "À suivre"}
                      </span>
                    </div>
                    {alert.detail && <p className="mt-1 text-sm text-slate-600">{alert.detail}</p>}
                    <time className="mt-1 block text-xs text-slate-400">
                      {new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" }).format(new Date(alert.created_at))}
                    </time>
                  </div>
                  <button
                    type="button"
                    onClick={() => void resolveAlert(alert)}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-navy hover:bg-slate-50"
                  >
                    Marquer traitée
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>

      {alertOpen && (
        <div role="dialog" aria-modal="true" aria-labelledby="create-alert-title" className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/60 p-4">
          <form onSubmit={saveAlert} className="w-full max-w-lg space-y-4 rounded-2xl bg-white p-6 shadow-2xl">
            <div>
              <h2 id="create-alert-title" className="text-xl font-black text-navy">Créer une alerte</h2>
              <p className="mt-1 text-sm text-slate-500">Signalez un point de production à l’équipe autorisée.</p>
            </div>
            <label className="block space-y-1.5 text-sm font-semibold text-slate-700">
              Titre
              <input required maxLength={120} value={alertTitle} onChange={(event) => setAlertTitle(event.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal" />
            </label>
            <label className="block space-y-1.5 text-sm font-semibold text-slate-700">
              Détail
              <textarea rows={3} maxLength={1000} value={alertDetail} onChange={(event) => setAlertDetail(event.target.value)} className="w-full resize-y rounded-lg border border-slate-300 px-3 py-2.5 font-normal" />
            </label>
            <label className="block space-y-1.5 text-sm font-semibold text-slate-700">
              Niveau
              <select value={alertSeverity} onChange={(event) => setAlertSeverity(event.target.value === "urgent" ? "urgent" : "attention")} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-normal">
                <option value="attention">À suivre</option>
                <option value="urgent">Urgent</option>
              </select>
            </label>
            <div className="flex justify-end gap-3">
              <button type="button" onClick={() => setAlertOpen(false)} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700">Annuler</button>
              <button type="submit" disabled={alertSaving} className="rounded-lg bg-navy px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
                {alertSaving ? "Enregistrement…" : "Créer l’alerte"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
