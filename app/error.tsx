"use client";

import { useEffect } from "react";

export default function DashboardError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("TV+A OS : erreur d'affichage", error);
  }, [error]);

  return (
    <main role="alert" className="flex min-h-[70dvh] items-center justify-center bg-slate-50 px-4 py-10">
      <section className="w-full max-w-xl rounded-2xl border border-red-200 bg-white p-6 shadow-sm">
        <p className="text-xs font-bold uppercase tracking-widest text-red-700">Erreur de chargement</p>
        <h1 className="mt-2 text-xl font-black text-slate-900">Cette rubrique ne peut pas s’afficher</h1>
        <p className="mt-3 text-sm leading-6 text-slate-600">Le système a rencontré une erreur. Les données n’ont pas été supprimées. Réessayez ou retournez au tableau de bord.</p>
        {error.digest && <p className="mt-3 break-all text-xs text-slate-500">Référence : {error.digest}</p>}
        <div className="mt-6 flex flex-wrap gap-3">
          <button type="button" onClick={reset} className="rounded-lg bg-blue-700 px-4 py-3 text-sm font-bold text-white">Réessayer</button>
          <a href="/dashboard" className="rounded-lg border border-slate-300 px-4 py-3 text-sm font-semibold text-slate-800">Tableau de bord</a>
        </div>
      </section>
    </main>
  );
}
