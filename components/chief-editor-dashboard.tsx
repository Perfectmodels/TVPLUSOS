"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { KpiCard } from "@/components/kpi-card";
import { PageHeader } from "@/components/page-header";
import { authenticatedRequest } from "@/lib/api-client";
import { workDay } from "@/lib/newsroom";
import { useNewsroomRealtime } from "@/lib/use-newsroom-realtime";

type CheckStatus = "ready" | "pending" | "untracked";
type PreparationCheck = {
  key: string;
  label: string;
  status: CheckStatus;
  detail: string;
};
type SubjectSummary = {
  id: string;
  title: string;
  show_name: string;
  subject_type: string;
  workflow_state: string;
  duration_seconds: number;
  jri_name: string | null;
  position: number;
};
type Edition = {
  id: string;
  name: string;
  air_date: string;
  subjectsCount: number;
  montageCount: number;
  totalDurationSeconds: number;
  ready: boolean;
  missingCount: number;
  untrackedCount: number;
  checks: PreparationCheck[];
  blockers: { subject: string; detail: string }[];
  subjects: SubjectSummary[];
};
type DashboardPayload = {
  date: string;
  editions: Edition[];
  alerts: { id: string; title: string; detail: string; severity: "attention" | "urgent"; created_at: string }[];
  summary: {
    editionsCount: number;
    subjectsCount: number;
    montageCount: number;
    missingCount: number;
    readyCount: number;
  };
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isCheck(value: unknown): value is PreparationCheck {
  return isRecord(value) &&
    typeof value.key === "string" &&
    typeof value.label === "string" &&
    (value.status === "ready" || value.status === "pending" || value.status === "untracked") &&
    typeof value.detail === "string";
}

function isSubject(value: unknown): value is SubjectSummary {
  return isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.title === "string" &&
    typeof value.show_name === "string" &&
    typeof value.subject_type === "string" &&
    typeof value.workflow_state === "string" &&
    typeof value.duration_seconds === "number" &&
    (typeof value.jri_name === "string" || value.jri_name === null) &&
    typeof value.position === "number";
}

function isEdition(value: unknown): value is Edition {
  return isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.name === "string" &&
    typeof value.air_date === "string" &&
    typeof value.subjectsCount === "number" &&
    typeof value.montageCount === "number" &&
    typeof value.totalDurationSeconds === "number" &&
    typeof value.ready === "boolean" &&
    typeof value.missingCount === "number" &&
    typeof value.untrackedCount === "number" &&
    Array.isArray(value.checks) && value.checks.every(isCheck) &&
    Array.isArray(value.blockers) && value.blockers.every((blocker) =>
      isRecord(blocker) && typeof blocker.subject === "string" && typeof blocker.detail === "string",
    ) &&
    Array.isArray(value.subjects) && value.subjects.every(isSubject);
}

function isSummary(value: unknown): value is DashboardPayload["summary"] {
  return isRecord(value) &&
    typeof value.editionsCount === "number" &&
    typeof value.subjectsCount === "number" &&
    typeof value.montageCount === "number" &&
    typeof value.missingCount === "number" &&
    typeof value.readyCount === "number";
}

function isDashboardPayload(value: unknown): value is DashboardPayload {
  if (
    !isRecord(value) ||
    typeof value.date !== "string" ||
    !Array.isArray(value.editions) || !value.editions.every(isEdition) ||
    !Array.isArray(value.alerts) || !value.alerts.every((alert) =>
      isRecord(alert) &&
      typeof alert.id === "string" &&
      typeof alert.title === "string" &&
      typeof alert.detail === "string" &&
      (alert.severity === "attention" || alert.severity === "urgent") &&
      typeof alert.created_at === "string",
    ) ||
    !isSummary(value.summary)
  ) {
    return false;
  }
  return true;
}

function parseDashboard(value: unknown): DashboardPayload {
  if (!isDashboardPayload(value)) {
    throw new Error("Les données du tableau de bord Chef d’édition sont invalides.");
  }
  return value;
}

const checkPresentation: Record<CheckStatus, { label: string; style: string; icon: string }> = {
  ready: { label: "Conforme", style: "bg-emerald-50 text-emerald-800", icon: "✓" },
  pending: { label: "À traiter", style: "bg-amber-50 text-amber-900", icon: "!" },
  untracked: { label: "Non suivi", style: "bg-slate-100 text-slate-700", icon: "—" },
};

function durationLabel(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

export function ChiefEditorDashboard() {
  const [date, setDate] = useState(workDay);
  const [payload, setPayload] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await authenticatedRequest(
        `/api/production/editing/overview?date=${encodeURIComponent(date)}`,
      );
      setPayload(parseDashboard(data));
    } catch (cause) {
      setPayload(null);
      setError(cause instanceof Error ? cause.message : "Impossible de charger les éditions.");
    } finally {
      setLoading(false);
    }
  }, [date]);

  useEffect(() => {
    void refresh();
  }, [refresh]);
  useNewsroomRealtime(() => { void refresh(); });

  return (
    <>
      <PageHeader
        eyebrow="TV+A OS · Production"
        title="Chef d’édition · Centre de préparation antenne"
        description="Organisez les éditions, finalisez les conducteurs et repérez les éléments à compléter avant transmission."
        actions={
          <label className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700">
            <span className="sr-only">Date des éditions</span>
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
      <main className="space-y-7 p-5 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-slate-600">
            Éditions du {new Intl.DateTimeFormat("fr-FR", { dateStyle: "long" }).format(new Date(`${date}T12:00:00`))}
          </p>
          <div className="flex flex-wrap gap-2">
            <Link href="/production/conducteurs" className="inline-flex min-h-10 items-center rounded-lg bg-navy px-4 text-sm font-semibold text-white hover:bg-blue-900">
              Ouvrir les conducteurs →
            </Link>
            <button type="button" onClick={() => void refresh()} disabled={loading} className="min-h-10 rounded-lg border border-slate-200 bg-white px-4 text-sm font-semibold text-navy hover:bg-slate-50 disabled:opacity-50">
              {loading ? "Actualisation…" : "Actualiser"}
            </button>
          </div>
        </div>

        {error && (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            <span>{error}</span>
            <button type="button" onClick={() => void refresh()} className="rounded-lg border border-red-300 bg-white px-3 py-2 font-semibold hover:bg-red-100">Réessayer</button>
          </div>
        )}

        <section aria-label="Indicateurs des éditions" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard label="Éditions à préparer" value={loading ? "…" : payload?.summary.editionsCount ?? "—"} hint="Conducteurs actifs à cette date" />
          <KpiCard label="Sujets en montage" value={loading ? "…" : payload?.summary.montageCount ?? "—"} hint="État enregistré dans la production" />
          <KpiCard label="Points à traiter" value={loading ? "…" : payload?.summary.missingCount ?? "—"} hint="Contrôles ou affectations incomplets" tone={payload?.summary.missingCount ? "alerte" : "default"} />
          <KpiCard label="Conducteurs prêts" value={loading ? "…" : payload?.summary.readyCount ?? "—"} hint="Tous les contrôles doivent être suivis et conformes" tone={payload?.summary.readyCount ? "live" : "default"} />
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
            <div>
              <h2 className="font-bold text-navy">Mes éditions</h2>
              <p className="mt-1 text-sm text-slate-500">Conducteurs existants et état de préparation calculé à partir des données enregistrées.</p>
            </div>
            <Link href="/production/conducteurs" className="rounded-lg px-3 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-50">Créer ou organiser une édition →</Link>
          </div>
          {loading ? (
            <p role="status" className="p-10 text-center text-sm text-slate-500">Chargement des éditions…</p>
          ) : !payload?.editions.length ? (
            <div className="p-10 text-center">
              <p className="font-semibold text-navy">Aucune édition enregistrée pour cette date.</p>
              <Link href="/production/conducteurs" className="mt-3 inline-flex min-h-10 items-center rounded-lg border border-slate-300 px-4 text-sm font-semibold text-navy hover:bg-slate-50">Créer un conducteur</Link>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {payload.editions.map((edition) => (
                <article key={edition.id} className="p-5 sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-lg font-bold text-navy">{edition.name}</h3>
                        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${edition.ready ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-900"}`}>
                          {edition.ready ? "Prêt" : "Préparation en cours"}
                        </span>
                      </div>
                      <p className="mt-1 text-sm text-slate-500">
                        {edition.subjectsCount} séquence(s) · {durationLabel(edition.totalDurationSeconds)} prévu
                        {edition.montageCount ? ` · ${edition.montageCount} en montage` : ""}
                      </p>
                    </div>
                    <Link href={`/production/conducteurs?conductor=${encodeURIComponent(edition.id)}`} className="inline-flex min-h-10 shrink-0 items-center rounded-lg border border-slate-300 px-4 text-sm font-semibold text-navy hover:border-blue-300 hover:bg-blue-50">
                      Ouvrir le conducteur →
                    </Link>
                  </div>

                  {!!edition.subjects.length && (
                    <div className="mt-4 overflow-x-auto rounded-xl border border-slate-100">
                      <table className="w-full min-w-[600px] text-left text-sm">
                        <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                          <tr><th className="px-3 py-2">Séquence</th><th className="px-3 py-2">Responsable</th><th className="px-3 py-2">État</th><th className="px-3 py-2 text-right">Durée</th></tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {edition.subjects.map((subject) => (
                            <tr key={subject.id}>
                              <td className="px-3 py-2.5 font-medium text-navy">{subject.title}</td>
                              <td className="px-3 py-2.5 text-slate-600">{subject.jri_name ?? "À affecter"}</td>
                              <td className="px-3 py-2.5 text-slate-600">{subject.workflow_state.replaceAll("_", " ")}</td>
                              <td className="px-3 py-2.5 text-right tabular-nums text-slate-600">{durationLabel(subject.duration_seconds)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  <details className="mt-4 rounded-xl border border-slate-200">
                    <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-navy">
                      Points de contrôle · {edition.checks.filter((check) => check.status === "ready").length}/{edition.checks.length} conformes
                    </summary>
                    <ul className="divide-y divide-slate-100 px-4">
                      {edition.checks.map((check) => {
                        const presentation = checkPresentation[check.status];
                        return (
                          <li key={check.key} className="flex flex-wrap items-start justify-between gap-3 py-3">
                            <div>
                              <p className="text-sm font-semibold text-slate-800">{check.label}</p>
                              <p className="mt-1 text-xs leading-5 text-slate-500">{check.detail}</p>
                            </div>
                            <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${presentation.style}`}>
                              {presentation.icon} {presentation.label}
                            </span>
                          </li>
                        );
                      })}
                      {edition.blockers.map((blocker, index) => (
                        <li key={`${blocker.subject}-${index}`} className="flex flex-wrap items-start justify-between gap-3 py-3">
                          <div>
                            <p className="text-sm font-semibold text-slate-800">{blocker.subject}</p>
                            <p className="mt-1 text-xs text-slate-500">{blocker.detail}</p>
                          </div>
                          <Link href={`/production/conducteurs?conductor=${encodeURIComponent(edition.id)}`} className="text-xs font-semibold text-blue-700 hover:underline">Corriger dans le conducteur</Link>
                        </li>
                      ))}
                    </ul>
                    {edition.untrackedCount > 0 && (
                      <p className="border-t border-slate-100 bg-slate-50 px-4 py-3 text-xs leading-5 text-slate-600">
                        La gestion des médias associés et la transmission avec accusé de réception à la régie ne sont pas encore reliées à ce parcours. L’édition ne sera donc pas déclarée prête sur la base de contrôles simulés.
                      </p>
                    )}
                  </details>
                </article>
              ))}
            </div>
          )}
        </section>

        <section className="grid gap-6 xl:grid-cols-[1fr_auto]">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="font-bold text-navy">Outils de préparation</h2>
            <div className="mt-4 flex flex-wrap gap-3">
              <Link href="/production/edition" className="rounded-lg border border-slate-200 px-4 py-3 text-sm font-semibold text-navy hover:border-blue-300">Production et ordre des séquences →</Link>
              <Link href="/production/presentateur" className="rounded-lg border border-slate-200 px-4 py-3 text-sm font-semibold text-navy hover:border-blue-300">Scripts et lancements →</Link>
              <Link href="/production/invites" className="rounded-lg border border-slate-200 px-4 py-3 text-sm font-semibold text-navy hover:border-blue-300">Équipes et invités →</Link>
              <Link href="/rapports" className="rounded-lg border border-slate-200 px-4 py-3 text-sm font-semibold text-navy hover:border-blue-300">Rapports d’édition →</Link>
            </div>
          </div>
          <aside className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="font-bold text-navy">Alertes de production</h2>
            {loading ? (
              <p role="status" className="mt-3 text-sm text-slate-500">Chargement…</p>
            ) : error ? (
              <p className="mt-3 text-sm text-slate-500">Alertes indisponibles.</p>
            ) : payload?.alerts.length ? (
              <ul className="mt-3 space-y-3">
                {payload.alerts.slice(0, 5).map((alert) => (
                  <li key={alert.id} className="max-w-sm border-t border-slate-100 pt-3">
                    <p className="font-semibold text-navy">{alert.title}</p>
                    {alert.detail && <p className="mt-1 text-xs text-slate-600">{alert.detail}</p>}
                    <span className={`mt-2 inline-flex rounded-full px-2 py-1 text-[11px] font-semibold ${alert.severity === "urgent" ? "bg-red-50 text-red-800" : "bg-amber-50 text-amber-800"}`}>
                      {alert.severity === "urgent" ? "Urgent" : "À suivre"}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-sm text-slate-500">Aucune alerte active.</p>
            )}
          </aside>
        </section>
      </main>
    </>
  );
}
