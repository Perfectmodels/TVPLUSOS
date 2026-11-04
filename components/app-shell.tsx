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
      if (!hasSession && !isPublicPage) {
        router.replace("/login");
      }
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
        if (isMounted) {
          setInitializationError(
            initializationError instanceof Error
              ? initializationError.message
              : String(initializationError),
          );
        }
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
        void Promise.resolve()
          .then(load)
          .catch((initializationError: unknown) => {
            if (isMounted) {
              setInitializationError(
                initializationError instanceof Error
                  ? initializationError.message
                  : String(initializationError),
              );
            }
          })
          .finally(() => {
            if (isMounted) setIsInitializing(false);
          });
      }
    });

    return () => {
      isMounted = false;
      sub.subscription.unsubscribe();
      if (channel) client.removeChannel(channel);
    };
  }, [isPublicPage, load, router]);

  if (isPublicPage) {
    return <main className="flex-1 min-w-0">{children}</main>;
  }

  if (isInitializing) return <BrandLoader />;

  if (appRole === "en_attente") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-navy p-6">
        <div className="max-w-md rounded-card bg-white p-8 text-center shadow-xl">
          <div className="text-xl font-black tracking-tight text-navy">Compte en attente</div>
          <p className="mt-3 text-sm text-slate-600">
            Votre compte a bien été créé. Un administrateur doit valider votre accès avant
            que vous puissiez utiliser TV+ OS.
          </p>
          <button
            onClick={async () => {
              await supabase?.auth.signOut();
              router.replace("/login");
            }}
            className="mt-6 rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-navy hover:bg-slate-50"
          >
            Se déconnecter
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen">
      <Sidebar />
      <main className="motion-fade-in flex-1 min-w-0">
        {(initializationError || error) && (
          <div className="border-b border-red-200 bg-red-50 px-8 py-3 text-sm text-red-700">
            Erreur de synchronisation : {initializationError || error}
          </div>
        )}
        {children}
      </main>
    </div>
  );
}
