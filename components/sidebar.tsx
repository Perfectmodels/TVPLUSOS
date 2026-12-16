"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatedTvEye } from "@/components/animated-tv-eye";
import { NotificationCenter } from "@/components/notification-center";
import { NavigationIcon } from "@/components/navigation-icon";
import { getDeskNavigationSections, isNavigationItemActive } from "@/lib/navigation";
import { supabase } from "@/lib/supabase";
import { useTeamStore } from "@/lib/store";
import {ROLES} from "@/lib/roles";
import {isRoleKey,type RoleKey} from "@/lib/types";
import { cn } from "@/lib/utils";

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const appRole = useTeamStore((state) => state.appRole);
  const roleMetiers = useTeamStore((state) => state.roleMetiers);
  const primary=useTeamStore(s=>s.roleMetier);
  const [scope,setScope]=useState<RoleKey|"administration"|"personnel"|null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [queryTab, setQueryTab] = useState<string | null>(null);
  const [filter,setFilter]=useState("");
  const clean=(value:string)=>value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim();
  const needle=clean(filter);
  const drawer = useRef<HTMLElement>(null);
  const denied=useTeamStore(s=>s.deniedModules);
  const available=ROLES.filter(r=>appRole==="admin"||roleMetiers.includes(r.key));
  const fallback=appRole==="admin"?"administration":primary&&roleMetiers.includes(primary)?primary:available[0]?.key??"personnel";
  const selectedScope=scope==="administration"&&appRole==="admin"||scope==="personnel"&&!!appRole&&appRole!=="en_attente"||isRoleKey(scope)&&available.some(r=>r.key===scope)?scope:fallback;
  const sections=getDeskNavigationSections(appRole,roleMetiers,denied,selectedScope as RoleKey|"administration"|"personnel");
  const visible=needle?sections.map(section=>({...section,items:section.items.filter(item=>clean(section.label+" "+item.label).includes(needle))})).filter(section=>section.items.length):sections;
  useEffect(() => {
    try { setCollapsed(localStorage.getItem("tvplus:sidebar-collapsed") === "true"); } catch { /* Optional preference. */ }
  }, []);
  useEffect(() => {
    setMobileOpen(false);setFilter("");
    const rolePath=pathname?.match(/^\/roles\/([^/]+)$/)?.[1];if(isRoleKey(rolePath))setScope(rolePath);
    const updateQuery = () => { const params = new URLSearchParams(window.location.search); setQueryTab(params.get("tab") ?? params.get("filter")); };
    updateQuery();
    window.addEventListener("popstate", updateQuery);
    return () => window.removeEventListener("popstate", updateQuery);
  }, [pathname]);
  useEffect(() => {
    if (!mobileOpen) return;
    const previousOverflow = document.body.style.overflow;
    const previousFocus = document.activeElement;
    document.body.style.overflow = "hidden";
    drawer.current?.querySelector<HTMLButtonElement>('button[aria-label="Fermer le menu"]')?.focus();
    const keyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileOpen(false);
      if (event.key !== "Tab") return;
      const elements = Array.from(drawer.current?.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input, select') ?? []).filter((element) => element.getClientRects().length);
      const first = elements[0]; const last = elements[elements.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    document.addEventListener("keydown", keyDown);
    return () => { document.body.style.overflow = previousOverflow; document.removeEventListener("keydown", keyDown); if (previousFocus instanceof HTMLElement) previousFocus.focus(); };
  }, [mobileOpen]);
  const toggleCollapsed = () => {setFilter("");setCollapsed((current) => { const next = !current; try { localStorage.setItem("tvplus:sidebar-collapsed", String(next)); } catch { /* Optional preference. */ } return next; });};
  const selectLink = (href: string) => {
    setFilter("");
    const params = new URLSearchParams(href.split("?")[1]);
    setQueryTab(params.get("tab") ?? params.get("filter")); setMobileOpen(false);
  };
  return <>
    <div className="sticky top-0 z-30 flex h-12 w-full shrink-0 items-center gap-3 border-b border-slate-200 bg-white px-4 md:hidden">
      <button type="button" aria-label={mobileOpen ? "Fermer le menu" : "Ouvrir le menu"} aria-controls="main-navigation" aria-expanded={mobileOpen} onClick={() => setMobileOpen((current) => !current)} className="flex h-11 w-11 items-center justify-center text-xl text-navy">☰</button>
      <Link href="/dashboard" onClick={() => setMobileOpen(false)} className="flex items-center gap-2"><Image src="/tvplus-aos-icon.png" alt="TV+ AOS" width={34} height={36} className="h-7 w-7 object-contain" priority /></Link>
    </div>
    {mobileOpen && <button type="button" aria-label="Fermer le menu" onClick={() => setMobileOpen(false)} className="fixed inset-0 z-40 bg-slate-950/50 md:hidden" />}
    <aside id="main-navigation" ref={drawer} aria-label="Navigation principale" data-collapsed={collapsed} className={cn("admin-sidebar fixed inset-y-0 left-0 z-50 flex h-[100dvh] w-[min(86vw,300px)] shrink-0 flex-col overflow-y-auto overscroll-contain bg-navy p-4 text-white transition-[width,transform] duration-200 md:sticky md:top-0 md:z-20 md:h-screen md:w-[250px] md:translate-x-0", mobileOpen ? "visible translate-x-0" : "invisible -translate-x-full md:visible md:translate-x-0")}>
      <div className="flex items-center justify-between gap-2 px-1 pb-4 pt-1"><Link href="/dashboard" onClick={() => selectLink("/dashboard")} className="flex min-w-0 items-center gap-2"><Image src="/TVplus-AOS.png" alt="TV+ AOS" width={40} height={42} priority className="h-10 w-10 shrink-0 object-contain" /><span className="sidebar-expanded-only"><span className="block text-[9px] uppercase tracking-[0.14em] text-slate-400">Espace interne</span></span></Link><div className="sidebar-regard sidebar-expanded-only" aria-hidden="true"><AnimatedTvEye compact /></div><button type="button" aria-label="Fermer le menu" onClick={() => setMobileOpen(false)} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-xl text-slate-300 md:hidden">×</button></div>
      <button type="button" aria-label={collapsed ? "Déployer le menu latéral" : "Réduire le menu latéral"} aria-expanded={!collapsed} onClick={toggleCollapsed} className="nav-fold mb-4 hidden min-h-9 items-center justify-center gap-2 rounded-lg border border-white/10 text-xs font-semibold text-slate-300 hover:bg-white/10 md:flex"><span aria-hidden="true">{collapsed ? "»" : "«"}</span><span className="sidebar-expanded-only">Réduire le menu</span></button>
      <div className="sidebar-expanded-only">
      {(appRole==="admin"||available.length>0)&&<label className="mb-3 block text-xs text-slate-300">Espace actif<select aria-label="Espace actif" className="mt-1 w-full rounded-lg border border-white/15 bg-navy px-2 py-2 text-sm text-white" value={selectedScope??fallback} onChange={e=>{const next=e.target.value;if(next==="administration"||next==="personnel"||isRoleKey(next)){setScope(next);setFilter("");setExpanded({});if(isRoleKey(next))router.push("/roles/"+next);else router.push("/dashboard")}}}>{appRole==="admin"&&<option value="administration">Administration générale</option>}{(appRole==="rh"||appRole==="pointeur")&&<option value="personnel">Personnel et pointage</option>}{available.map(r=><option key={r.key} value={r.key}>{r.label}</option>)}</select></label>}
      <label className="nav-find"><svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>
      <input type="search" aria-label="Filtrer le menu" placeholder="Rechercher un outil" value={filter} onChange={e=>setFilter(e.target.value)} onKeyDown={e=>{if(e.key==="Escape"&&filter){e.stopPropagation();setFilter("")}if(e.key==="Enter"&&needle&&visible.length===1&&visible[0].items.length===1){const href=visible[0].items[0].href;selectLink(href);router.push(href)}}}/></label>
      {needle&&!visible.length&&<p role="status" className="px-2 pb-3 text-sm">Aucun outil trouvé.</p>}
      <p className="nav-caption mb-3 px-2 text-[10px] font-bold uppercase tracking-widest text-slate-500">{appRole === "admin" ? "Administration générale" : "Mon espace de travail"}</p>{appRole !== "admin" && <NotificationCenter />}</div>
      <nav aria-label="Espaces de travail" className="space-y-1">{visible.map((section) => {
        const active = section.items.some((item) => isNavigationItemActive(item.href, pathname, queryTab));
        const open = !!needle || (expanded[section.key] ?? active);
        return <div key={section.key} data-current={active}><button disabled={!!needle} type="button" title={section.label} aria-label={section.label} aria-controls={`nav-${section.key}`} aria-expanded={open} onClick={() => {
          if (collapsed && window.matchMedia("(min-width: 768px)").matches) { toggleCollapsed(); setExpanded((current) => ({ ...current, [section.key]: true })); }
          else setExpanded((current) => ({ ...current, [section.key]: !open }));
        }} className={cn("sidebar-section-button flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[13px] font-semibold transition-colors", active ? "bg-blue-500/15 text-blue-100" : "text-slate-300 hover:bg-white/5 hover:text-white")}><NavigationIcon name={section.key} /><span className="sidebar-expanded-only min-w-0 flex-1">{section.label}</span><span aria-hidden="true" className="nav-angle sidebar-expanded-only"/></button>
          <div hidden={!open} id={`nav-${section.key}`} className="sidebar-submenu my-1 ml-5 space-y-0.5 border-l border-white/10 pl-3">{section.items.map((item) => { const selected = isNavigationItemActive(item.href, pathname, queryTab); return <Link key={item.href} href={item.href} onClick={() => selectLink(item.href)} aria-current={selected ? "page" : undefined} className={cn("block min-h-10 rounded-lg px-3 py-2.5 text-xs leading-5", selected ? "bg-white/10 font-bold text-white" : "text-slate-400 hover:bg-white/5 hover:text-white")}>{item.label}</Link>; })}</div>
        </div>;
      })}</nav>
      {supabase && <button type="button" onClick={async () => { await supabase?.auth.signOut(); router.replace("/login"); }} aria-label="Se déconnecter" title="Se déconnecter" className="nav-exit mt-auto flex min-h-12 items-center justify-center gap-2 border-t border-white/10 pt-4 text-xs text-slate-400 hover:text-white"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" fill="none" strokeWidth="1.8"><path d="M10 4H4v16h6M9 12h12m-5-5 5 5-5 5"/></svg><span className="sidebar-expanded-only">Se déconnecter</span></button>}
    </aside>
  </>;
}
