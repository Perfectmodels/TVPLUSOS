"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  canAccessGuestStation,
  canAccessProductionModule,
} from "@/lib/production";
import { ROLES } from "@/lib/roles";
import { supabase } from "@/lib/supabase";
import { useTeamStore } from "@/lib/store";
import { cn } from "@/lib/utils";

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const appRole = useTeamStore((state) => state.appRole);
  const roleMetier = useTeamStore((state) => state.roleMetier);
  const modules = [
    { key: "overview", href: "/dashboard", label: "Tableau de bord" },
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

  const linkClass = (active: boolean) =>
    cn(
      "motion-nav-link block rounded-lg px-3 py-2 text-sm",
      active
        ? "bg-navy-3 font-semibold text-white"
        : "text-slate-300 hover:bg-navy-2 hover:text-white",
    );

  return (
    <aside className="sticky top-0 flex h-screen w-[280px] shrink-0 flex-col overflow-y-auto bg-navy p-5 text-white">
      <div className="mb-8">
        <div className="flex items-center gap-3">
          <Image
            src="/logo-tvplus.png"
            alt="TV+ Afrique"
            width={52}
            height={54}
            priority
            className="h-12 w-12 object-contain"
          />
          <div>
            <div className="text-2xl font-black tracking-tight">TV+ OS</div>
            <div className="mt-1 text-[11px] uppercase tracking-widest text-slate-400">
              Groupe TV+ Afrique
            </div>
          </div>
        </div>
      </div>

      <nav className="space-y-1">
        {modules
          .filter((item) => canAccessProductionModule(appRole, roleMetier, item.key))
          .map((item) => (
          <Link
            key={item.key}
            href={item.href}
            className={linkClass(pathname === item.href)}
          >
            {item.label}
          </Link>
        ))}
      </nav>

      {canUseTeamTools && (
        <>
          <div className="mb-2 mt-8 text-[11px] font-semibold uppercase tracking-widest text-slate-400">
            Équipes
          </div>
          <nav className="space-y-1">
            <Link href="/equipes" className={linkClass(pathname === "/equipes")}>
              Toutes les équipes
            </Link>
            <Link href="/pointage" className={linkClass(pathname === "/pointage")}>
              Système de pointage
            </Link>
          </nav>
        </>
      )}

      {(canAccessGuestStation(appRole, roleMetier, "accueil") ||
        canAccessGuestStation(appRole, roleMetier, "maquillage") ||
        canAccessGuestStation(appRole, roleMetier, "plateau")) && (
        <>
          <div className="mb-2 mt-8 text-[11px] font-semibold uppercase tracking-widest text-slate-400">
            Postes invités
          </div>
          <nav className="space-y-1">
            {(["accueil", "maquillage", "plateau"] as const)
              .filter((station) => canAccessGuestStation(appRole, roleMetier, station))
              .map((station) => (
                <Link
                  key={station}
                  href={`/production/scanner/${station}`}
                  className={linkClass(pathname === `/production/scanner/${station}`)}
                >
                  Scanner · {station[0].toLocaleUpperCase("fr") + station.slice(1)}
                </Link>
              ))}
          </nav>
        </>
      )}

      {appRole === "admin" && (
        <>
          <div className="mb-2 mt-8 text-[11px] font-semibold uppercase tracking-widest text-slate-400">
            Administration
          </div>
          <nav className="space-y-1">
            <Link href="/admin" className={linkClass(pathname === "/admin")}>
              Gestion des accès
            </Link>
          </nav>
        </>
      )}

      {roleMetier && (
        <>
          <div className="mb-2 mt-8 text-[11px] font-semibold uppercase tracking-widest text-slate-400">
            Mon espace métier
          </div>
          <nav className="space-y-1">
            {ROLES.filter((role) => role.key === roleMetier).map((r) => (
              <Link
                key={r.key}
                href={`/roles/${r.key}`}
                className={linkClass(pathname === `/roles/${r.key}`)}
              >
                {r.label}
              </Link>
            ))}
          </nav>
        </>
      )}

      {supabase && (
        <button
          onClick={logout}
          className="mt-auto pt-8 text-left text-sm text-slate-400 hover:text-white"
        >
          Se déconnecter
        </button>
      )}
    </aside>
  );
}
