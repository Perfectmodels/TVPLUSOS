"use client";

import { KpiCard } from "@/components/kpi-card";
import { MembersTable } from "@/components/members-table";
import { PageHeader } from "@/components/page-header";
import { presenceOf } from "@/lib/presence";
import type { RoleConfig } from "@/lib/roles";
import { useTeamStore } from "@/lib/store";

const STATE_LABEL = {
  termine: "Terminé",
  en_cours: "En cours",
  a_venir: "À venir",
} as const;

export function RoleDashboard({ config }: { config: RoleConfig }) {
  const members = useTeamStore((s) => s.members);
  const pointages = useTeamStore((s) => s.pointages);

  const team = members.filter((m) => m.role === config.key);
  const presences = team.map((m) => presenceOf(m, pointages[m.id]));
  const presents = presences.filter((p) => p === "present").length;
  const absents = presences.filter((p) => p === "absent").length;
  const actifs = team.filter((m) => m.statut === "actif").length;
  const tauxPresence = actifs ? Math.round((presents / actifs) * 100) : 0;

  return (
    <>
      <PageHeader
        eyebrow="Espace métier · TV+ Afrique"
        title={config.label}
        description={config.description}
      />

      <div className="space-y-8 p-5 sm:p-8">
        <section aria-label="Indicateurs de l'équipe" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <KpiCard label="Effectif" value={team.length} hint={`${actifs} membres actifs`} />
          <KpiCard label="Présents aujourd'hui" value={presents} hint="Pointages du jour" tone="live" />
          <KpiCard label="Absents" value={absents} hint="Membres actifs non pointés" tone="rec" />
          {config.indicateurs.map((indicateur) => (
            <KpiCard key={indicateur.label} label={indicateur.label} value={indicateur.value} />
          ))}
        </section>

        <section className="grid gap-6 xl:grid-cols-[minmax(0,1.65fr)_minmax(280px,0.8fr)]">
          <div className="overflow-hidden rounded-card border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-wrap items-end justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
              <div>
                <h2 className="text-lg font-bold text-navy">{config.dashboard.agendaTitle}</h2>
                <p className="mt-1 text-sm text-slate-500">Les temps forts et actions de votre équipe</p>
              </div>
              <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-accent">
                {config.dashboard.agenda.length} étapes
              </span>
            </div>

            <ol className="divide-y divide-slate-100">
              {config.dashboard.agenda.map((item) => (
                <li key={`${item.time}-${item.title}`} className="flex gap-4 px-5 py-5 sm:px-6">
                  <div className="w-14 shrink-0 pt-0.5 font-mono text-sm font-semibold text-slate-500">
                    {item.time}
                  </div>
                  <div className="relative flex min-w-0 flex-1 gap-3">
                    <span
                      aria-hidden="true"
                      className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${
                        item.state === "termine"
                          ? "bg-live"
                          : item.state === "en_cours"
                            ? "bg-accent ring-4 ring-blue-50"
                            : "bg-slate-300"
                      }`}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="font-semibold text-navy">{item.title}</h3>
                        <span
                          className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                            item.state === "termine"
                              ? "bg-emerald-50 text-emerald-700"
                              : item.state === "en_cours"
                                ? "bg-blue-50 text-blue-700"
                                : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {STATE_LABEL[item.state]}
                        </span>
                      </div>
                      <p className="mt-1 text-sm leading-6 text-slate-500">{item.detail}</p>
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          <aside className="space-y-6">
            <section className="rounded-card border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <h2 className="text-lg font-bold text-navy">{config.dashboard.focusTitle}</h2>
              <div className="mt-4 space-y-3">
                {config.dashboard.focus.map((item) => (
                  <div key={item.label} className="rounded-xl bg-slate-50 p-4">
                    <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      {item.label}
                    </div>
                    <div className="mt-1 text-2xl font-black tracking-tight text-navy">{item.value}</div>
                    <p className="mt-1 text-xs text-slate-500">{item.detail}</p>
                  </div>
                ))}
              </div>
            </section>

            <section className="rounded-card border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="font-bold text-navy">Présence de l&apos;équipe</h2>
                  <p className="mt-1 text-sm text-slate-500">{presents} sur {actifs} membres actifs</p>
                </div>
                <span className="text-xl font-black text-live">{tauxPresence}%</span>
              </div>
              <div
                className="mt-4 h-2 overflow-hidden rounded-full bg-slate-100"
                role="progressbar"
                aria-label="Taux de présence"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={tauxPresence}
              >
                <div className="h-full rounded-full bg-live transition-all" style={{ width: `${tauxPresence}%` }} />
              </div>
              <div className="mt-3 flex justify-between text-xs text-slate-500">
                <span>{presents} présent{presents > 1 ? "s" : ""}</span>
                <span>{Math.max(actifs - presents, 0)} à pointer</span>
              </div>
            </section>
          </aside>
        </section>

        <section className="overflow-hidden rounded-card border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-4 sm:px-6">
            <div>
              <h2 className="text-lg font-bold text-navy">Membres de l&apos;équipe</h2>
              <p className="mt-1 text-sm text-slate-500">Effectif et présence en temps réel</p>
            </div>
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
              {team.length} membre{team.length === 1 ? "" : "s"}
            </span>
          </div>
          <MembersTable members={team} showPresence />
        </section>
      </div>
    </>
  );
}
