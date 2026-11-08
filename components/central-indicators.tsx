"use client";

import { useCallback, useEffect, useState } from "react";
import { authenticatedRequest } from "@/lib/api-client";
import { useNewsroomRealtime } from "@/lib/use-newsroom-realtime";

type Indicators = Record<string, number | null>;
type Snapshot = {
  generatedAt: string;
  scope: "organisation" | "personnel";
  indicators: Indicators;
};

const LABELS: { key: string; label: string; href: string }[] = [
  { key: "veille", label: "Veille", href: "/veille" },
  { key: "sujets", label: "Sujets", href: "/production/edition" },
  { key: "conducteurs", label: "Conducteurs", href: "/production/conducteurs" },
  { key: "contenus", label: "CMS", href: "/cms" },
  { key: "publications", label: "Publications", href: "/numerique" },
  { key: "missions", label: "Missions", href: "/redaction" },
  { key: "taches", label: "Tâches", href: "/redaction" },
];

export function CentralIndicators() {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await authenticatedRequest("/api/dashboard/central");
      if (!data || typeof data !== "object" || !("indicators" in data) ||
          !("scope" in data) || !("generatedAt" in data)) {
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
      {error && <p role="alert" className="mb-3 text-sm text-red-700">{error}</p>}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {LABELS.map(({ key, label, href }) => {
          const count = snapshot?.indicators[key];
          return (
            <div key={key} className="rounded-xl border border-slate-100 bg-slate-50 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
              <p className="mt-2 text-2xl font-black text-navy">
                {loading && !snapshot ? "…" : count == null ? "—" : count.toLocaleString("fr-FR")}
              </p>
              {count != null && <a href={href} className="mt-2 inline-block text-xs font-medium text-blue-700 hover:underline">Ouvrir le module</a>}
            </div>
          );
        })}
      </div>
      <p className="mt-3 text-xs text-slate-500">« — » signifie que cet indicateur n'est pas accessible pour votre rôle.</p>
    </section>
  );
}
