"use client";

import { useEffect, useRef, useState } from "react";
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
  const menuButton = useRef<HTMLButtonElement>(null);
  const drawer = useRef<HTMLElement>(null);
  const appRole = useTeamStore((state) => state.appRole);
  const roleMetiers = useTeamStore((state) => state.roleMetiers);
  const sections = [
    { key: "redaction", label: "Rédaction", items: [
      { key: "editorial", href: "/veille", label: "Veille éditoriale" },
      { key: "tasks", href: "/redaction", label: "Conférences et missions" },
      { key: "newsroom", href: "/redaction/suivi", label: "Suivi rédaction & digital" },
      { key: "tasks", href: "/redaction/repertoire", label: "Répertoire éditorial" },
      { key: "cms", href: "/cms", label: "CMS éditorial" },
    ] },
    { key: "production", label: "Production", items: [
      { key: "timeline", href: "/production/edition", label: "Suivi de production" },
    ] },
    { key: "antenne", label: "Antenne", items: [
      { key: "writing", href: "/production/conducteurs", label: "Conducteurs" },
      { key: "presenter", href: "/production/presentateur", label: "Présentation" },
      { key: "guests", href: "/production/invites", label: "Invités et intervenants" },
    ] },
    { key: "digital", label: "Digital", items: [
      { key: "digital", href: "/numerique", label: "Publications numériques" },
    ] },
    { key: "mediatheque", label: "Médiathèque", items: [
      { key: "archives", href: "/archives", label: "Archives éditoriales" },
    ] },
    { key: "direction", label: "Direction", items: [
      { key: "reports", href: "/rapports", label: "Rapports d’activité" },
    ] },
  ] as const;
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const canUseTeamTools = appRole === "admin" || appRole === "rh" || appRole === "pointeur";

  useEffect(() => { setMobileOpen(false); }, [pathname]);
  useEffect(() => {
    if (!mobileOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const previousFocus = document.activeElement;
    drawer.current?.querySelector<HTMLButtonElement>('button[aria-label="Fermer le menu"]')?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileOpen(false);
      if (event.key === "Tab") {
        const elements = Array.from(drawer.current?.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input, select, textarea') ?? []).filter((element) => element.getClientRects().length > 0);
        const first = elements[0]; const last = elements[elements.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
      if (previousFocus instanceof HTMLElement) previousFocus.focus();
    };
  }, [mobileOpen]);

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
      {appRole && appRole !== "en_attente" && (
        <nav><Link href="/dashboard" onClick={() => setMobileOpen(false)} className={linkClass(pathname === "/dashboard")}>Tableau de bord</Link></nav>
      )}
      {sections.map((section) => {
        const available = section.items.filter(item => canAccessProductionModule(appRole, roleMetiers, item.key));
        if (!available.length) return null;
        const open = expanded[section.key] ?? true;
        return (
          <div key={section.key} className="mt-2">
            <button type="button" aria-expanded={open} aria-controls={`nav-${section.key}`} onClick={() => setExpanded((current) => ({ ...current, [section.key]: !open }))}
              className="flex min-h-11 w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm font-semibold text-white hover:bg-navy-2">
              {section.label}<span aria-hidden="true" className="text-slate-400">{open ? "−" : "+"}</span>
            </button>
            {open && <nav id={`nav-${section.key}`} aria-label={section.label} className="ml-2 space-y-0.5 border-l border-white/15 pl-2">
              {available.map(item => <Link key={item.href} href={item.href} onClick={() => setMobileOpen(false)}
                aria-current={pathname === item.href ? "page" : undefined} className={linkClass(pathname === item.href)}>{item.label}</Link>)}
            </nav>}
          </div>
        );
      })}

      {(canUseTeamTools || roleMetiers.length > 0) && <>
        <div className="mb-2 mt-8 text-[11px] font-semibold uppercase tracking-widest text-slate-400">Équipes</div>
        <nav className="space-y-1">
          <Link href="/equipes" onClick={() => setMobileOpen(false)} className={linkClass(pathname === "/equipes")}>Toutes les équipes</Link>
          <Link href="/pointage" onClick={() => setMobileOpen(false)} className={linkClass(pathname === "/pointage")}>Système de pointage</Link>
          {roleMetiers.length > 0 && <div className="mt-2 border-t border-white/10 pt-2">
            <button type="button" aria-expanded={!!expanded.metiers} onClick={() => setExpanded((current) => ({ ...current, metiers: !current.metiers }))}
              className="w-full rounded-lg px-3 py-2 text-left text-sm text-slate-200 hover:bg-navy-2">Espaces métier {expanded.metiers ? "−" : "+"}</button>
            {expanded.metiers && <nav className="ml-2 border-l border-white/15 pl-2">
              {ROLES.filter(role => roleMetiers.includes(role.key)).map(role =>
                <Link key={role.key} href={`/roles/${role.key}`} onClick={() => setMobileOpen(false)}
                  className={linkClass(pathname === `/roles/${role.key}`)}>{role.label}</Link>)}
            </nav>}
          </div>}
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

    </>
  );
  return (
    <>
      <div className="sticky top-0 z-30 flex h-16 w-full items-center gap-3 border-b border-slate-200 bg-white px-4 shadow-sm md:hidden">
        <button ref={menuButton} type="button" aria-label={mobileOpen ? "Fermer le menu" : "Ouvrir le menu"} aria-controls="main-navigation"
          aria-expanded={mobileOpen} onClick={() => setMobileOpen((open) => !open)}
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-xl text-navy">
          {mobileOpen ? "×" : "☰"}
        </button>
        <Link href="/dashboard" className="flex min-w-0 items-center gap-2">
          <Image src="/logo-tvplus.png" alt="TV+ Afrique" width={36} height={38} priority className="h-9 w-9 object-contain" />
          <span className="truncate text-base font-black tracking-tight text-navy">OS</span>
        </Link>


      </div>

      {mobileOpen && <button type="button" aria-label="Fermer le menu" onClick={() => setMobileOpen(false)}
        className="fixed inset-0 z-40 bg-slate-950/50 md:hidden" />}

      <aside id="main-navigation" ref={drawer} aria-label="Navigation principale" className={cn(
        "fixed inset-y-0 left-0 z-50 flex h-[100dvh] w-[min(86vw,300px)] shrink-0 flex-col overflow-y-auto overscroll-contain bg-navy p-5 text-white shadow-2xl transition-transform duration-200 md:sticky md:top-0 md:z-20 md:h-screen md:w-[280px] md:translate-x-0 md:shadow-none",
        mobileOpen ? "visible translate-x-0" : "invisible -translate-x-full md:visible md:translate-x-0",
      )}>
        <div className="mb-8 flex items-center justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <Image src="/logo-tvplus.png" alt="TV+ Afrique" width={52} height={54} priority className="h-12 w-12 object-contain" />
            <div className="min-w-0">
              <div className="text-2xl font-black tracking-tight">OS</div>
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
