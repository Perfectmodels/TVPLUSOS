"use client";

import { AnimatedCount } from "./animated-count";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { authenticatedRequest } from "@/lib/api-client";
import { useNewsroomRealtime } from "@/lib/use-newsroom-realtime";
import { ActivityChart } from "@/components/activity-chart";
import { canAccessProductionModule, type ProductionModule } from "@/lib/production";
import { useTeamStore } from "@/lib/store";

type Indicators = Record<string, number | null>;
type Snapshot = {
  generatedAt: string;
  scope: "organisation" | "personnel";
  indicators: Indicators;
  warnings?: string[];
};

const LABELS: { key: string; label: string; href: string }[] = [
  { key: "veille", label: "Veille", href: "/veille" },
  { key: "sujets", label: "Sujets", href: "/production/edition" },
  { key: "conducteurs", label: "Conducteurs", href: "/production/conducteurs" },
  { key: "contenus", label: "CMS", href: "/cms" },
  { key: "publications", label: "Publications", href: "/numerique" },
  { key: "missions", label: "Missions", href: "/redaction?tab=missions" },
  { key: "taches", label: "Tâches", href: "/redaction?tab=missions" },
];

export function CentralIndicators({ showChart = true }: { showChart?: boolean }) {
  const appRole = useTeamStore((state) => state.appRole);
  const roles = useTeamStore((state) => state.roleMetiers);
  const denied=useTeamStore(state=>state.deniedModules);
  const moduleFor: Record<string, ProductionModule> = { veille: "editorial", sujets: "timeline", conducteurs: "writing", contenus: "cms", publications: "digital", missions: "tasks", taches: "tasks" };
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await authenticatedRequest("/api/dashboard/central");
      if (!data || typeof data !== "object" || !("indicators" in data) ||
          !("scope" in data) || !("generatedAt" in data) || !data.indicators || typeof data.indicators !== "object" ||
          !Object.values(data.indicators).every((count) => count === null || (typeof count === "number" && Number.isFinite(count) && count >= 0))) {
        throw new Error("Réponse des indicateurs invalide.");
      }
      setSnapshot(data as Snapshot);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Indicateurs indisponibles.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);
  useNewsroomRealtime(refresh);

  return (
    <section aria-label="Indicateurs transversaux" className="rounded-card border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-bold text-navy">Activité éditoriale transversale</h2>
          <p className="mt-1 text-xs text-slate-500">
            {snapshot?.scope === "organisation" ? "Vue de l'organisation" : "Vue de vos affectations"}
            {snapshot ? ` · Actualisé à ${new Date(snapshot.generatedAt).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}` : ""}
          </p>
        </div>
        <button type="button" onClick={() => void refresh()} disabled={loading}
          className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-navy hover:bg-slate-50 disabled:opacity-50">
          {loading ? "Actualisation…" : "Actualiser"}
        </button>
      </div>
      {error && <div role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"><span>{error}</span><button type="button" onClick={() => void refresh()} className="rounded-lg border border-red-300 bg-white px-3 py-2 font-semibold hover:bg-red-100">Réessayer</button></div>}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {LABELS.map(({ key, label, href }) => {
          const count = snapshot?.indicators[key];
          return (
            <div key={key} className="group min-w-0 rounded-xl border border-slate-200 bg-slate-50/70 p-4 transition-colors hover:border-blue-200 hover:bg-blue-50/50">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
              <p className="mt-2 text-2xl font-black text-navy">
                {loading && !snapshot ? <span role="status" aria-label="Chargement" className="block h-7 w-14 animate-pulse rounded-md bg-slate-200" /> : count == null ? "—" : <AnimatedCount value={count} />}
              </p>
              {canAccessProductionModule(appRole, roles, moduleFor[key],denied) && <Link href={href} className="mt-3 inline-flex min-h-9 items-center rounded-lg px-2 text-xs font-bold text-blue-700 hover:bg-blue-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600">Ouvrir le module <span aria-hidden="true" className="ml-1">→</span></Link>}
            </div>
          );
        })}
      </div>
      <p className="mt-3 text-xs text-slate-500">« — » : indicateur indisponible ou hors de votre périmètre. Les compteurs représentent les éléments non archivés, toutes dates confondues.</p>
      {!!snapshot?.warnings?.length && <p role="status" className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">Sources temporairement indisponibles : {snapshot.warnings.map((key) => LABELS.find((entry) => entry.key === key)?.label ?? key).join(", ")}. Les autres indicateurs restent disponibles.</p>}
      {showChart && snapshot && <div className="mt-5"><ActivityChart title="Répartition de l’activité" description={snapshot.scope === "organisation" ? "Nombre d’éléments non archivés par module dans l’organisation." : "Nombre d’éléments dans votre périmètre personnel."} values={LABELS.flatMap(({ key, label }) => { const count = snapshot.indicators[key]; return typeof count === "number" ? [{ label, value: count }] : []; })} /></div>}
    </section>
  );
}
