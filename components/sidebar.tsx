"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { NotificationCenter } from "@/components/notification-center";
import { AnimatedTvEye } from "@/components/animated-tv-eye";
import { canAccessGuestStation, canAccessProductionModule } from "@/lib/production";
import { ROLES } from "@/lib/roles";
import { supabase } from "@/lib/supabase";
import { useTeamStore } from "@/lib/store";
import { cn } from "@/lib/utils";

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const appRole = useTeamStore((state) => state.appRole);
  const roleMetiers = useTeamStore((state) => state.roleMetiers);
  const modules = [
    { key: "overview", href: "/dashboard", label: "Tableau de bord" },
    { key: "editorial", href: "/veille", label: "Veille éditoriale" },
    { key: "tasks", href: "/redaction", label: "Conférences & missions" },
    { key: "digital", href: "/numerique", label: "Publications numériques" },
    { key: "archives", href: "/archives", label: "Archives éditoriales" },
    { key: "cms", href: "/cms", label: "CMS éditorial" },
    { key: "reports", href: "/rapports", label: "Rapports d’activité" },
    { key: "writing", href: "/production/conducteurs", label: "Conducteur · Rédaction" },
    { key: "timeline", href: "/production/edition", label: "Timeline · Chef d’édition" },
    { key: "presenter", href: "/production/presentateur", label: "Conducteur · Présentateur" },
    { key: "guests", href: "/production/invites", label: "Parcours invités" },
  ] as const;
  const canUseTeamTools = appRole === "admin" || appRole === "rh" || appRole === "pointeur";

  const logout = async () => {
    await supabase?.auth.signOut();
    router.replace("/login");
  };

  const linkClass = (active: boolean) => cn(
    "motion-nav-link block min-h-11 rounded-lg px-3 py-3 text-sm",
    active ? "bg-navy-3 font-semibold text-white" : "text-slate-300 hover:bg-navy-2 hover:text-white",
  );

  const navigation = (
    <>
      <div className="mb-4 rounded-xl bg-white/5 p-2"><AnimatedTvEye compact /></div>
      <NotificationCenter />
      <nav className="space-y-1">
        {modules.filter((item) => canAccessProductionModule(appRole, roleMetiers, item.key)).map((item) => (
          <Link key={item.key} href={item.href} onClick={() => setMobileOpen(false)}
            className={linkClass(pathname === item.href)}>{item.label}</Link>
        ))}
      </nav>

      {canUseTeamTools && <>
        <div className="mb-2 mt-8 text-[11px] font-semibold uppercase tracking-widest text-slate-400">Équipes</div>
        <nav className="space-y-1">
          <Link href="/equipes" onClick={() => setMobileOpen(false)} className={linkClass(pathname === "/equipes")}>Toutes les équipes</Link>
          <Link href="/pointage" onClick={() => setMobileOpen(false)} className={linkClass(pathname === "/pointage")}>Système de pointage</Link>
        </nav>
      </>}
      {(canAccessGuestStation(appRole, roleMetiers, "accueil") ||
        canAccessGuestStation(appRole, roleMetiers, "maquillage") ||
        canAccessGuestStation(appRole, roleMetiers, "plateau")) && (
        <>
          <div className="mb-2 mt-8 text-[11px] font-semibold uppercase tracking-widest text-slate-400">
            Postes invités
          </div>
          <nav className="space-y-1">
            {(["accueil", "maquillage", "plateau"] as const)
              .filter((station) => canAccessGuestStation(appRole, roleMetiers, station))
              .map((station) => (
                <Link
                  key={station}
                  href={`/production/scanner/${station}`}
                  onClick={() => setMobileOpen(false)}
                  className={linkClass(pathname === `/production/scanner/${station}`)}
                >
                  Scanner · {station[0].toLocaleUpperCase("fr") + station.slice(1)}
                </Link>
              ))}
          </nav>
        </>
      )}

      {appRole === "admin" && <>
        <div className="mb-2 mt-8 text-[11px] font-semibold uppercase tracking-widest text-slate-400">Administration</div>
        <nav className="space-y-1">
          <Link href="/admin" onClick={() => setMobileOpen(false)} className={linkClass(pathname === "/admin")}>Gestion des accès</Link>
        </nav>
      </>}

      {roleMetiers.length > 0 && (
        <>
          <div className="mb-2 mt-8 text-[11px] font-semibold uppercase tracking-widest text-slate-400">
            Mes espaces métier
          </div>
          <nav className="space-y-1">
            {ROLES.filter((role) => roleMetiers.includes(role.key)).map((r) => (
              <Link
                key={r.key}
                href={`/roles/${r.key}`}
                onClick={() => setMobileOpen(false)}
                className={linkClass(pathname === `/roles/${r.key}`)}
              >
                {r.label}
              </Link>
            ))}
          </nav>
        </>
      )}
    </>
  );
  return (
    <>
      <div className="sticky top-0 z-30 flex h-16 w-full items-center justify-between border-b border-slate-200 bg-white px-4 shadow-sm md:hidden">
        <Link href="/dashboard" className="flex min-w-0 items-center gap-2">
          <Image src="/logo-tvplus.png" alt="TV+ Afrique" width={36} height={38} priority className="h-9 w-9 object-contain" />
          <span className="truncate text-base font-black tracking-tight text-navy">TV+A OS</span>
        </Link>
        <button type="button" aria-label={mobileOpen ? "Fermer le menu" : "Ouvrir le menu"}
          aria-expanded={mobileOpen} onClick={() => setMobileOpen((open) => !open)}
          className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-xl text-navy">
          {mobileOpen ? "×" : "☰"}
        </button>
      </div>

      {mobileOpen && <button type="button" aria-label="Fermer le menu" onClick={() => setMobileOpen(false)}
        className="fixed inset-0 z-40 bg-slate-950/50 md:hidden" />}

      <aside className={cn(
        "fixed inset-y-0 left-0 z-50 flex h-[100dvh] w-[min(86vw,300px)] shrink-0 flex-col overflow-y-auto overscroll-contain bg-navy p-5 text-white shadow-2xl transition-transform duration-200 md:sticky md:top-0 md:z-20 md:h-screen md:w-[280px] md:translate-x-0 md:shadow-none",
        mobileOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0",
      )}>
        <div className="mb-8 flex items-center justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <Image src="/logo-tvplus.png" alt="TV+ Afrique" width={52} height={54} priority className="h-12 w-12 object-contain" />
            <div className="min-w-0">
              <div className="text-2xl font-black tracking-tight">TV+A OS</div>
              <div className="mt-1 text-[11px] uppercase tracking-widest text-slate-400">Groupe TV+ Afrique</div>
            </div>
          </div>
          <button type="button" onClick={() => setMobileOpen(false)} aria-label="Fermer le menu"
            className="ml-2 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-xl text-slate-300 hover:bg-white/10 md:hidden">×</button>
        </div>

        {navigation}

        {supabase && <button onClick={logout}
          className="mt-auto min-h-11 pt-8 text-left text-sm text-slate-400 hover:text-white">Se déconnecter</button>}
      </aside>
    </>
  );
}
