"use client";

import { useState } from "react";
import { KpiCard } from "@/components/kpi-card";
import { PageHeader } from "@/components/page-header";
import { PRESENCE_STYLE, presenceOf } from "@/lib/presence";
import { ROLE_BY_KEY, ROLES } from "@/lib/roles";
import { useTeamStore } from "@/lib/store";
import type { RoleKey } from "@/lib/types";
import { cn } from "@/lib/utils";

export default function PointagePage() {
  const members = useTeamStore((s) => s.members);
  const pointages = useTeamStore((s) => s.pointages);
  const pointer = useTeamStore((s) => s.pointer);
  const [roleFilter, setRoleFilter] = useState<RoleKey | "all">("all");

  const visibles = members.filter(
    (m) => m.statut === "actif" && (roleFilter === "all" || m.role === roleFilter),
  );
  const presences = visibles.map((m) => presenceOf(m, pointages[m.id]));
  const count = (p: string) => presences.filter((x) => x === p).length;

  return (
    <>
      <PageHeader
        eyebrow="Administration"
        title="Système de pointage"
        description="Enregistrement des arrivées et départs de tous les membres du groupe"
        actions={
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value as RoleKey | "all")}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="all">Toutes les équipes</option>
            {ROLES.map((r) => (
              <option key={r.key} value={r.key}>
                {r.label}
              </option>
            ))}
          </select>
        }
      />

      <div className="mobile-content space-y-6 p-8">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard label="Effectif actif" value={visibles.length} />
          <KpiCard label="Présents" value={count("present")} tone="live" />
          <KpiCard label="Sans pointage" value={count("absent")} tone="rec" />
          <KpiCard label="Partis" value={count("parti")} />
        </div>

        <div className="table-scroll overflow-x-auto rounded-card border border-slate-200 bg-white shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-5 py-3 font-semibold">Membre</th>
                <th className="px-5 py-3 font-semibold">Équipe</th>
                <th className="px-5 py-3 font-semibold">Arrivée</th>
                <th className="px-5 py-3 font-semibold">Départ</th>
                <th className="px-5 py-3 font-semibold">État</th>
                <th className="px-5 py-3 text-right font-semibold">Pointer</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibles.map((m) => {
                const p = pointages[m.id];
                const presence = presenceOf(m, p);
                return (
                  <tr key={m.id} className="hover:bg-slate-50">
                    <td className="px-5 py-3 font-semibold text-navy">{m.nom}</td>
                    <td className="px-5 py-3 text-slate-600">{ROLE_BY_KEY[m.role].label}</td>
                    <td className="px-5 py-3 font-mono text-slate-700">{p?.arrivee ?? "—"}</td>
                    <td className="px-5 py-3 font-mono text-slate-700">{p?.depart ?? "—"}</td>
                    <td className="px-5 py-3">
                      <span className={cn(
                        "rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset",
                        PRESENCE_STYLE[presence].className,
                      )}>
                        {presence==="absent"?"Sans pointage":PRESENCE_STYLE[presence].label}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-right">
                      <div className="inline-flex gap-2">
                        <button
                          disabled={!!p?.arrivee}
                          onClick={() => pointer(m.id, "arrivee")}
                          className="min-h-10 rounded-lg bg-navy px-3 py-2 text-xs font-semibold text-white hover:bg-navy-3 disabled:opacity-40"
                        >
                          Arrivée
                        </button>
                        <button
                          disabled={!p?.arrivee || !!p?.depart}
                          onClick={() => pointer(m.id, "depart")}
                          className="min-h-10 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-navy hover:bg-slate-50 disabled:opacity-40"
                        >
                          Départ
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {visibles.length === 0 && (
            <div className="px-6 py-10 text-center text-sm text-slate-500">
              Aucun membre actif dans cette équipe.
            </div>
          )}
        </div>
      </div>
    </>
  );
}

