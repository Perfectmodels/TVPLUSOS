"use client";

import { useEffect, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import {AccountGuard} from "./account-guard";
import { BrandLoader } from "@/components/brand-loader";
import { TeamComms } from "./team-comms";
import { BreakingAlert } from "@/components/breaking-alert";
import { canAccessProductionModule } from "@/lib/production";
import { Sidebar } from "@/components/sidebar";
import { DashboardSwitcher } from "@/components/dashboard-switcher";
import { DashboardRoleProvider } from "@/components/dashboard-role-context";
import { canOpenRole, dashboardOwnsPath, roleDashboardTools, roleFromPath } from "@/lib/dashboard-navigation";
import type {RoleKey} from "@/lib/types";
import { supabase } from "@/lib/supabase";
import { useTeamStore } from "@/lib/store";
import { withTimeout } from "@/lib/async-timeout";

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const liveScreen=["/production/regie","/production/presentateur","/roles/realisateur","/roles/presentateur"].includes(pathname);
  const router = useRouter();
  const load = useTeamStore((s) => s.load);
  const error = useTeamStore((s) => s.error);
  const appRole = useTeamStore((s) => s.appRole);
  const loaded = useTeamStore((s) => s.loaded);
  const roles=useTeamStore(s=>s.roleMetiers);
  const denied=useTeamStore(s=>s.deniedModules);
  const userId=useTeamStore(s=>s.userId);
  const [scope,setScope]=useState<{role:RoleKey;userId:string}|null>(null);
  const routeRole=roleFromPath(pathname);
  const retainedRole=scope&&scope.userId===userId&&canOpenRole(appRole,roles,scope.role)&&dashboardOwnsPath(scope.role,pathname,roleDashboardTools(appRole,roles,scope.role,denied))?scope.role:null;
  const activeRole=routeRole&&canOpenRole(appRole,roles,routeRole)?routeRole:retainedRole;
  const alertRole=activeRole?"pointeur":appRole;
  const alertAssignments=activeRole?[activeRole]:roles;
  useEffect(()=>{
    if(routeRole&&userId&&canOpenRole(appRole,roles,routeRole)){
      setScope(old=>old?.role===routeRole&&old.userId===userId?old:{role:routeRole,userId});
    }else if(!retainedRole)setScope(null);
  },[routeRole,userId,appRole,roles,retainedRole]);
  const [isInitializing, setIsInitializing] = useState(Boolean(supabase));
  const [initializationError, setInitializationError] = useState<string | null>(null);
  const isPublicPage = pathname === "/" || pathname === "/login" || pathname === "/inscription" || pathname === "/auth/callback" || pathname === "/mot-de-passe-oublie" || (pathname.startsWith("/participer/")||pathname.startsWith("/invitation/")||pathname.startsWith("/sondage/"));

  useEffect(() => {
    if (!supabase || pathname === "/inscription" || pathname === "/auth/callback" || (pathname.startsWith("/participer/")||pathname.startsWith("/invitation/")||pathname.startsWith("/sondage/"))) return;
    const client = supabase;
    let isMounted = true;
    let channel: ReturnType<typeof client.channel> | null = null;
    let authTimer: ReturnType<typeof setTimeout> | null = null;

    const redirectIfLoggedOut = (hasSession: boolean) => {
      if (!hasSession && !isPublicPage) router.replace("/login");
    };

    setIsInitializing(true);
    setInitializationError(null);

    const initialize = async () => {
      try {
        const { data, error: sessionError } = await withTimeout(client.auth.getSession(), 12000, "La session ne répond pas. Réessayez ou reconnectez-vous.");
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
      if (event === "SIGNED_OUT") {
        useTeamStore.getState().reset();
        setIsInitializing(false);
      }
      if (event === "SIGNED_IN" && session) {
        const current = useTeamStore.getState();
        if (current.userId && current.userId !== session.user.id) current.reset();
        if (authTimer) clearTimeout(authTimer);
        // Leave the auth callback before requesting auth again; never hide an already loaded page on focus.
        authTimer = setTimeout(() => {
          if (!isMounted) return;
          setInitializationError(null);
          void load().finally(() => { if (isMounted) setIsInitializing(false); });
        }, 0);
      }
    });

    return () => {
      isMounted = false;
      sub.subscription.unsubscribe();
      if (authTimer) clearTimeout(authTimer);
      if (channel) client.removeChannel(channel);
    };
  }, [isPublicPage, load, router, pathname]);

  if (isPublicPage) return <main className="min-w-0 w-full flex-1">{children}</main>;
  if (isInitializing && !loaded) return <BrandLoader />;

  if (!appRole) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
        <section role="alert" className="w-full max-w-lg rounded-2xl border border-amber-200 bg-white p-6 shadow-sm">
          <h1 className="text-xl font-bold text-navy">Tableau de bord indisponible</h1>
          <p className="mt-2 text-sm text-slate-700">Votre session est ouverte, mais les autorisations du compte n’ont pas pu être chargées. Aucune donnée n’a été supprimée.</p>
          {(initializationError || error) && <p className="mt-3 break-words text-sm text-red-700">{initializationError || error}</p>}
          <div className="mt-5 flex flex-wrap gap-3">
            <button type="button" disabled={isInitializing} onClick={() => { setIsInitializing(true); setInitializationError(null); void load().finally(() => setIsInitializing(false)); }} className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{isInitializing ? "Chargement…" : "Réessayer le chargement"}</button>
            <button type="button" onClick={async () => { await supabase?.auth.signOut(); router.replace("/login"); }} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-navy">Se reconnecter</button>
          </div>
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
    <AccountGuard key={userId}><div className="aos flex min-h-screen w-full min-w-0 flex-col md:flex-row">
      <a href="#contenu-principal" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-lg focus:bg-white focus:p-3">Aller au contenu</a>
      <Sidebar activeRole={activeRole} />
      {userId&&<TeamComms liveScreen={liveScreen} key={"team-"+userId} userId={userId} reviewer={canAccessProductionModule(alertRole,alertAssignments,"overview",denied)}/>}
      {userId&&!liveScreen&&!(["overview","timeline","presenter"] as const).some(m=>denied.includes(m))&&(["overview","timeline","presenter"] as const).some(m=>canAccessProductionModule(alertRole,alertAssignments,m,denied))&&<BreakingAlert key={userId} userId={userId}/> }
      <video aria-hidden="true" className="aos-motion-eye" autoPlay muted loop playsInline preload="auto" poster="/images/tvplus-eye.webp" src="/media/tvplus-eye.mp4" />
      <main id="contenu-principal" tabIndex={-1} className="min-h-[calc(100dvh-4rem)] min-w-0 w-full flex-1 pb-20 overflow-x-clip md:min-h-screen">
        {(initializationError || error) && (
          <div className="break-anywhere border-b border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 sm:px-8">
            Erreur de synchronisation : {initializationError || error}
          </div>
        )}
        <DashboardSwitcher activeRole={activeRole}/>
        <DashboardRoleProvider role={activeRole}>{children}</DashboardRoleProvider>
      </main>
    </div></AccountGuard>
  );
}
