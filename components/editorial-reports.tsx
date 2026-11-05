"use client";

import { useCallback, useEffect, useState } from "react";
import { PageHeader } from "@/components/page-header";
import { authenticatedRequest } from "@/lib/api-client";

type ReportData = {
  period: { from: string; to: string };
  summary: {
    detected: number; urgent: number; verifications: number; events: number; activeEvents: number;
    conferences: number; decisions: number; decisionsExecuted: number; subjects: number;
    subjectsDelivered: number; subjectsBroadcast: number; missions: number; overdueMissions: number;
    tasks: number; overdueTasks: number; publications: number; publicationsPublished: number; archives: number;
  };
  publicationPlatforms: { platform: string; total: number; published: number }[];
  daily: { date: string; watch: number; subjects: number; publications: number }[];
  activity: { id: string; actor_name: string; entity_type: string; action: string; summary: string; created_at: string }[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isReport(value: unknown): value is ReportData {
  return isRecord(value) && isRecord(value.period) && typeof value.period.from === "string" &&
    typeof value.period.to === "string" && isRecord(value.summary) && Array.isArray(value.daily) &&
    Array.isArray(value.publicationPlatforms) && Array.isArray(value.activity);
}

function isoDate(date: Date) {
  return new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())).toISOString().slice(0, 10);
}

function lastWeek() {
  const end = new Date();
  const start = new Date(end);
  start.setDate(start.getDate() - 6);
  return { from: isoDate(start), to: isoDate(end) };
}

const platformLabels: Record<string, string> = {
  site: "Site Internet", application: "Application", facebook: "Facebook", instagram: "Instagram",
  x: "X", tiktok: "TikTok", youtube: "YouTube", linkedin: "LinkedIn", messagerie: "Messagerie", partenaire: "Partenaire",
};

const entityLabels: Record<string, string> = {
  source: "Source", watch_item: "Veille", verification: "Vérification", event: "Événement",
  subject: "Sujet", conference: "Conférence", decision: "Décision", mission: "Mission",
  task: "Tâche", publication: "Publication", archive: "Archive",
};

const actionLabels: Record<string, string> = {
  create: "Créé", update: "Modifié", verify: "Vérifié", convert: "Rattaché", archive: "Archivé",
};

export function EditorialReports() {
  const [range, setRange] = useState(lastWeek);
  const [data, setData] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const payload = await authenticatedRequest(`/api/editorial/reports?from=${range.from}&to=${range.to}`);
      if (!isReport(payload)) throw new Error("Les données du rapport sont invalides.");
      setData(payload);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Impossible de charger le rapport éditorial.");
    } finally {
      setLoading(false);
    }
  }, [range.from, range.to]);

  useEffect(() => { void load(); }, [load]);

  const summary = data?.summary;
  const maxDaily = Math.max(1, ...(data?.daily ?? []).flatMap((day) => [day.watch, day.subjects, day.publications]));

  return (
    <>
      <PageHeader
        eyebrow="Pilotage · Rapports internes"
        title="Rapports d’activité"
        description="Suivez le volume et l’avancement des workflows éditoriaux sur une période donnée."
        actions={<button type="button" onClick={() => void load()} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-navy">Actualiser</button>}
      />
      <div className="space-y-6 p-5 sm:p-8">
        {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</div>}
        <section className="flex flex-wrap items-end gap-3 rounded-card border border-slate-200 bg-white p-5 shadow-sm">
          <label className="space-y-1 text-xs font-semibold text-slate-600">Du
            <input type="date" value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} className="block rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal text-navy" />
          </label>
          <label className="space-y-1 text-xs font-semibold text-slate-600">Au
            <input type="date" value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} className="block rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal text-navy" />
          </label>
          <p className="pb-2 text-xs text-slate-500">Période maximale : 90 jours. Les chiffres proviennent des enregistrements TV+A OS, pas des statistiques des plateformes sociales.</p>
        </section>

        <section aria-label="Synthèse des opérations" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Metric label="Éléments de veille" value={loading ? "…" : summary?.detected ?? 0} hint={`${summary?.urgent ?? 0} urgents`} />
          <Metric label="Vérifications consignées" value={loading ? "…" : summary?.verifications ?? 0} />
          <Metric label="Événements suivis" value={loading ? "…" : summary?.events ?? 0} hint={`${summary?.activeEvents ?? 0} actifs`} />
          <Metric label="Conférences" value={loading ? "…" : summary?.conferences ?? 0} />
          <Metric label="Décisions" value={loading ? "…" : summary?.decisions ?? 0} hint={`${summary?.decisionsExecuted ?? 0} exécutées`} />
          <Metric label="Sujets de production" value={loading ? "…" : summary?.subjects ?? 0} hint={`${summary?.subjectsDelivered ?? 0} livrés · ${summary?.subjectsBroadcast ?? 0} diffusés`} />
          <Metric label="Missions en retard" value={loading ? "…" : summary?.overdueMissions ?? 0} alert={!!summary?.overdueMissions} hint={`${summary?.missions ?? 0} missions créées`} />
          <Metric label="Publications numériques" value={loading ? "…" : summary?.publications ?? 0} hint={`${summary?.publicationsPublished ?? 0} publications consignées`} />
          <Metric label="Tâches en retard" value={loading ? "…" : summary?.overdueTasks ?? 0} alert={!!summary?.overdueTasks} hint={`${summary?.tasks ?? 0} tâches créées`} />
          <Metric label="Archives indexées" value={loading ? "…" : summary?.archives ?? 0} />
        </section>

        <div className="grid gap-6 xl:grid-cols-[1.4fr_0.8fr]">
          <section className="rounded-card border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="mb-5"><h2 className="text-lg font-bold text-navy">Activité quotidienne</h2><p className="mt-1 text-sm text-slate-500">Éléments de veille, sujets créés et brouillons numériques.</p></div>
            {!data?.daily.length ? <p className="py-8 text-center text-sm text-slate-500">Aucune activité sur cette période.</p> : <div className="space-y-3">
              {data.daily.map((day) => <div key={day.date} className="grid grid-cols-[86px_1fr] items-center gap-3">
                <time className="text-xs font-semibold text-slate-500">{new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${day.date}T12:00:00Z`))}</time>
                <div className="space-y-1.5">
                  <Bar label="Veille" value={day.watch} max={maxDaily} color="bg-blue-500" />
                  <Bar label="Sujets" value={day.subjects} max={maxDaily} color="bg-violet-500" />
                  <Bar label="Digital" value={day.publications} max={maxDaily} color="bg-emerald-500" />
                </div>
              </div>)}
            </div>}
            <div className="mt-5 flex flex-wrap gap-4 text-xs text-slate-500"><Legend label="Veille" color="bg-blue-500" /><Legend label="Sujets" color="bg-violet-500" /><Legend label="Digital" color="bg-emerald-500" /></div>
          </section>

          <section className="overflow-hidden rounded-card border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-100 px-5 py-4"><h2 className="font-bold text-navy">Publications par plateforme</h2><p className="mt-1 text-xs text-slate-500">Suivi interne uniquement</p></div>
            {!data?.publicationPlatforms.length ? <p className="p-6 text-sm text-slate-500">Aucune publication dans cette période.</p> : <ul className="divide-y divide-slate-100">{data.publicationPlatforms.map((platform) => <li key={platform.platform} className="flex items-center justify-between gap-3 px-5 py-3"><span className="text-sm font-semibold text-navy">{platformLabels[platform.platform] ?? platform.platform}</span><span className="text-xs text-slate-500">{platform.published} publiée{platform.published === 1 ? "" : "s"} / {platform.total}</span></li>)}</ul>}
          </section>
        </div>

        <section className="overflow-hidden rounded-card border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 px-5 py-4"><h2 className="font-bold text-navy">Journal éditorial récent</h2><p className="mt-1 text-xs text-slate-500">Créations, décisions et changements consignés pour la période</p></div>
          {!data?.activity.length ? <p className="p-6 text-sm text-slate-500">Aucune activité journalisée sur cette période.</p> : <ul className="divide-y divide-slate-100">{data.activity.map((entry) => <li key={entry.id} className="flex flex-col gap-1 px-5 py-3 sm:flex-row sm:items-center sm:justify-between"><div><p className="text-sm font-medium text-navy">{entry.summary}</p><p className="mt-0.5 text-xs text-slate-500">{entityLabels[entry.entity_type] ?? entry.entity_type} · {actionLabels[entry.action] ?? entry.action} · {entry.actor_name}</p></div><time className="shrink-0 text-xs text-slate-400">{new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeStyle: "short" }).format(new Date(entry.created_at))}</time></li>)}</ul>}
        </section>
      </div>
    </>
  );
}

function Metric({ label, value, hint, alert = false }: { label: string; value: number | string; hint?: string; alert?: boolean }) {
  return <div className="rounded-card border border-slate-200 bg-white p-5 shadow-sm"><div className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</div><div className={`mt-2 text-3xl font-black ${alert ? "text-rec" : "text-navy"}`}>{value}</div>{hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}</div>;
}

function Bar({ label, value, max, color }: { label: string; value: number; max: number; color: string }) {
  return <div className="flex items-center gap-2"><span className="w-12 text-[10px] text-slate-400">{label}</span><div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100"><div className={`h-full rounded-full ${color}`} style={{ width: `${(value / max) * 100}%` }} /></div><span className="w-5 text-right text-[10px] font-semibold text-slate-600">{value}</span></div>;
}

function Legend({ label, color }: { label: string; color: string }) {
  return <span className="inline-flex items-center gap-1.5"><span className={`h-2 w-2 rounded-full ${color}`} />{label}</span>;
}
