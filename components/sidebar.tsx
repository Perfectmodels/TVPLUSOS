"use client";

import { useEffect, useRef, useState } from "react";
import "./desk-motion.css";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

import { NotificationCenter } from "@/components/notification-center";
import { NavigationIcon } from "@/components/navigation-icon";
import { getNavigationSections, isNavigationItemActive } from "@/lib/navigation";
import {roleDashboardSections,defaultDashboard} from "@/lib/dashboard-navigation";
import type {RoleKey} from "@/lib/types";
import { supabase } from "@/lib/supabase";
import { useTeamStore } from "@/lib/store";


export function Sidebar({activeRole=null}:{activeRole?:RoleKey|null}={}) {
  const pathname = usePathname();
  const router = useRouter();
  const appRole = useTeamStore((state) => state.appRole);
  const roleMetiers = useTeamStore((state) => state.roleMetiers);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [hidden,setHidden]=useState(false);
  const [opened,setOpened]=useState<Record<string,boolean>>({});
  const [queryTab, setQueryTab] = useState<string | null>(null);
  const [filter,setFilter]=useState("");
  const clean=(value:string)=>value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim();
  const needle=clean(filter);
  const drawer = useRef<HTMLElement>(null);
  const denied=useTeamStore(s=>s.deniedModules);
  const primary=useTeamStore(s=>s.roleMetier);
  const available = activeRole ? roleDashboardSections(appRole,roleMetiers,activeRole,denied) : getNavigationSections(appRole, roleMetiers,denied);
  const sections=available;
  const matches=(href:string)=>isNavigationItemActive(href,pathname,queryTab);
  const homeHref=activeRole?"/roles/"+activeRole:defaultDashboard(appRole,roleMetiers,primary);
  const visible=needle?sections.map(section=>({...section,items:section.items.filter(item=>clean(section.label+" "+item.label).includes(needle))})).filter(section=>section.items.length):sections;
  useEffect(() => {
    setMobileOpen(false);setFilter("");setOpened({});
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
  const selectLink = (href: string) => {
    setFilter("");
    const params = new URLSearchParams(href.split("?")[1]);
    setQueryTab(params.get("tab") ?? params.get("filter")); setMobileOpen(false);
  };
  const current=sections.find(section=>section.items.some(item=>matches(item.href)));
  const direct=new Map(sections.flatMap(s=>s.items.map(i=>[i.href,i] as const)));
  const quick=[
    ["/production/conducteurs","Conducteurs","production"],
    ["/production/regie","Régie en direct","antenne"],
    ["/production/public","Messages du public","digital"],
    ["/production/presentateur","Présentation et prompteur","mediatheque"],
    ["/redaction?tab=missions","Missions et affectations","redaction"],
  ].filter(([href])=>direct.has(href));
  const navLink=(href:string,label:string,icon?:string)=>
    <Link key={href} href={href} aria-current={matches(href)?"page":undefined} onClick={()=>selectLink(href)}>
      {icon&&<NavigationIcon name={icon}/>}<span>{label}</span>
    </Link>;
  const menu=<nav className="aos-menu" aria-label="Espaces et fonctionnalités">
    {!needle&&<>
      {navLink(homeHref,"Tableau de bord","overview")}
      {activeRole&&appRole==="admin"&&homeHref!=="/dashboard"&&navLink("/dashboard","Retour à l’administration","systeme")}
      {!!quick.length&&<div className="aos-shortcuts"><small>Accès rapides</small>
       {quick.map(([href,label,icon])=>navLink(href,label,icon))}</div>}
      <small>{activeRole?"Mon poste":"Tous les espaces"}</small>
    </>}
    {visible.map(section=>{
      const items=section.items.filter(i=>needle||i.href!==homeHref);
      if(!items.length)return null;
      const icon=section.key==="pilot"?"rapports":section.key;
      if(items.length===1)return navLink(items[0].href,section.key==="pilot"?"TV+ Pilot":items[0].label,icon);
      const open=!!needle||(opened[section.key]??(section.key===current?.key&&section.key!=="overview"||section.key==="role-tools"));
      return <section key={section.key}>
       <button type="button" aria-expanded={open} onClick={()=>{setFilter("");setOpened(v=>({...v,[section.key]:!open}))}}>
        <NavigationIcon name={icon}/>{section.label}<span aria-hidden="true">{open?"−":"+"}</span>
       </button>
       {open&&items.map(i=>navLink(i.href,i.label))}
      </section>
    })}
    {!visible.length&&<p role="status">Aucun outil trouvé.</p>}
    {!needle&&!direct.has("/compte")&&navLink("/compte","Mon compte","collaborateurs")}
  </nav>;
  const exit=async()=>{await supabase?.auth.signOut();router.replace("/login")};
  return <>
    <aside className="aos-rail" data-collapsed={hidden} aria-label="Navigation principale">
      <Link className="aos-brand" href={homeHref}>TV<span>+</span> AOS</Link>
      <input type="search" aria-label="Rechercher un outil" placeholder="Rechercher un outil…" value={filter} onChange={e=>setFilter(e.target.value)}/>
      {menu}
    </aside>
    <header className="os-bar">
      <div className="os-top">
        <button className="os-icon" aria-label="Afficher ou masquer la navigation" aria-expanded={!hidden} onClick={()=>setHidden(!hidden)}>☰ <span>Menu</span></button>
        <button type="button" className="os-icon mobile-open" aria-label="Ouvrir le menu" aria-expanded={mobileOpen} aria-controls="os-drawer" onClick={()=>setMobileOpen(true)}>☰ <span>Menu</span></button>
        <Link className="os-logo" href={homeHref}><Image src="/tvplus-aos-icon.png" alt="" width={34} height={34} priority/> TV+ AOS</Link>
        <span className="workspace-name">{pathname==="/pilot"?"Pilot":"AOS"} <span>/ {pathname==="/pilot"?"Direction":current?.label||"Accueil"}</span></span>
        <Link className="switch-product" href={pathname==="/pilot"?homeHref:"/pilot"}>{pathname==="/pilot"?"TV+ AOS":"TV+ Pilot"} ↗</Link>
        {pathname!=="/compte"&&<NotificationCenter/>}
        <Link href="/compte" className="os-icon" title="Mon compte et notifications" aria-label="Mon compte et notifications"><svg width="22" height="22" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.7" fill="none"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg></Link>
        {supabase&&<button type="button" className="os-icon" title="Se déconnecter" aria-label="Se déconnecter" onClick={exit}>
          <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M10 4H4v16h6M9 12h12m-5-5 5 5-5 5"/></svg>
        </button>}
      </div>
    </header>
    {mobileOpen&&<>
      <button type="button" aria-label="Fermer le menu" className="os-shade" onClick={()=>setMobileOpen(false)}/>
      <aside id="os-drawer" className="os-drawer" ref={drawer} role="dialog" aria-modal="true" aria-label="Espaces de travail">
        <div><strong>TV+ AOS</strong><button className="os-icon" aria-label="Fermer le menu" onClick={()=>setMobileOpen(false)}>×</button></div>
        <input type="search" aria-label="Filtrer le menu" placeholder="Rechercher un outil" value={filter} onChange={e=>setFilter(e.target.value)}/>
        {menu}
      </aside>
    </>}
  </>;
}
