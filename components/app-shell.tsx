"use client";

import { useEffect, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { BrandLoader } from "@/components/brand-loader";
import { Sidebar } from "@/components/sidebar";
import { supabase } from "@/lib/supabase";
import { useTeamStore } from "@/lib/store";

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const load = useTeamStore((s) => s.load);
  const error = useTeamStore((s) => s.error);
  const appRole = useTeamStore((s) => s.appRole);
  const [isInitializing, setIsInitializing] = useState(Boolean(supabase));
  const [initializationError, setInitializationError] = useState<string | null>(null);
  const isPublicPage = pathname === "/" || pathname === "/login";

  useEffect(() => {
    if (!supabase) return;
    const client = supabase;
    let isMounted = true;
    let channel: ReturnType<typeof client.channel> | null = null;

    const redirectIfLoggedOut = (hasSession: boolean) => {
      if (!hasSession && !isPublicPage) router.replace("/login");
    };

    setIsInitializing(true);
    setInitializationError(null);

    const initialize = async () => {
      try {
        const { data, error: sessionError } = await client.auth.getSession();
        if (sessionError) throw sessionError;
        redirectIfLoggedOut(!!data.session);
        if (!data.session) return;
        await load();
        if (!isMounted) return;
        channel = client
          .channel("equipes-temps-reel")
          .on("postgres_changes", { event: "*", schema: "public", table: "membres" }, () => load())
          .on("postgres_changes", { event: "*", schema: "public", table: "pointages" }, () => load())
          .subscribe();
      } catch (initializationError) {
        if (isMounted) setInitializationError(
          initializationError instanceof Error ? initializationError.message : String(initializationError),
        );
      } finally {
        if (isMounted) setIsInitializing(false);
      }
    };

    void initialize();
    const { data: sub } = client.auth.onAuthStateChange((event, session) => {
      redirectIfLoggedOut(!!session);
      if (event === "SIGNED_IN" && session) {
        setIsInitializing(true);
        setInitializationError(null);
        void Promise.resolve().then(load).catch((initializationError: unknown) => {
          if (isMounted) setInitializationError(
            initializationError instanceof Error ? initializationError.message : String(initializationError),
          );
        }).finally(() => { if (isMounted) setIsInitializing(false); });
      }
    });

    return () => {
      isMounted = false;
      sub.subscription.unsubscribe();
      if (channel) client.removeChannel(channel);
    };
  }, [isPublicPage, load, router]);

  if (isPublicPage) return <main className="min-w-0 w-full flex-1">{children}</main>;
  if (isInitializing) return <BrandLoader />;

  if (!appRole) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
        <section role="alert" className="w-full max-w-lg rounded-2xl border border-amber-200 bg-white p-6 shadow-sm">
          <h1 className="text-xl font-bold text-navy">Tableau de bord indisponible</h1>
          <p className="mt-2 text-sm text-slate-700">Votre session est ouverte, mais les autorisations du compte n'ont pas pu être chargées. Aucune donnée n'a été supprimée.</p>
          {(initializationError || error) && <p className="mt-3 break-words text-sm text-red-700">{initializationError || error}</p>}
          <button type="button" onClick={() => { setIsInitializing(true); setInitializationError(null); void load().catch((cause: unknown) => setInitializationError(cause instanceof Error ? cause.message : String(cause))).finally(() => setIsInitializing(false)); }} className="mt-5 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white">Réessayer le chargement</button>
        </section>
      </div>
    );
  }

  if (appRole === "en_attente") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-navy p-4 sm:p-6">
        <div className="w-full max-w-md rounded-card bg-white p-5 text-center shadow-xl sm:p-8">
          <div className="text-xl font-black tracking-tight text-navy">Compte en attente</div>
          <p className="mt-3 text-sm text-slate-600">
            Votre compte a bien été créé. Un administrateur doit valider votre accès avant
            que vous puissiez utiliser TV+A OS.
          </p>
          <button onClick={async () => { await supabase?.auth.signOut(); router.replace("/login"); }}
            className="mt-6 min-h-11 rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-navy hover:bg-slate-50">
            Se déconnecter
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen w-full min-w-0 flex-col md:flex-row">
      <Sidebar />
      <main id="contenu-principal" className="motion-fade-in min-h-[calc(100dvh-4rem)] min-w-0 w-full flex-1 overflow-x-clip md:min-h-screen">
        {(initializationError || error) && (
          <div className="break-anywhere border-b border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 sm:px-8">
            Erreur de synchronisation : {initializationError || error}
          </div>
        )}
        {children}
      </main>
    </div>
  );
}
