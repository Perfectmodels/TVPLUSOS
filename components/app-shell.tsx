"use client";

import { useEffect, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Sidebar } from "@/components/sidebar";
import { supabase } from "@/lib/supabase";
import { useTeamStore } from "@/lib/store";

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const load = useTeamStore((s) => s.load);
  const error = useTeamStore((s) => s.error);
  const appRole = useTeamStore((s) => s.appRole);
  const isPublicPage = pathname === "/" || pathname === "/login";

  useEffect(() => {
    if (!supabase) return;
    const client = supabase;
    let channel: ReturnType<typeof client.channel> | null = null;

    const redirectIfLoggedOut = (hasSession: boolean) => {
      if (!hasSession && !isPublicPage) {
        router.replace("/login");
      }
    };

    client.auth.getSession().then(async ({ data }) => {
      redirectIfLoggedOut(!!data.session);
      if (!data.session) return;
      await load();
      channel = client
        .channel("equipes-temps-reel")
        .on("postgres_changes", { event: "*", schema: "public", table: "membres" }, () => load())
        .on("postgres_changes", { event: "*", schema: "public", table: "pointages" }, () => load())
        .subscribe();
    });

    const { data: sub } = client.auth.onAuthStateChange((_event, session) => {
      redirectIfLoggedOut(!!session);
    });

    return () => {
      sub.subscription.unsubscribe();
      if (channel) client.removeChannel(channel);
    };
  }, [isPublicPage, load, router]);

  if (isPublicPage) {
    return <main className="flex-1 min-w-0">{children}</main>;
  }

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
        {error && (
          <div className="border-b border-red-200 bg-red-50 px-8 py-3 text-sm text-red-700">
            Erreur de synchronisation : {error}
          </div>
        )}
        {children}
      </main>
    </div>
  );
}
