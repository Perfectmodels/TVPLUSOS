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
  const [compact,setCompact]=useState(true);
  const [group,setGroup]=useState<string|null>(null);
  const [expanded, setExpanded] = useState<{route:string; key:string|null} | null>(null);
  const [queryTab, setQueryTab] = useState<string | null>(null);
  const [filter,setFilter]=useState("");
  const clean=(value:string)=>value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim();
  const needle=clean(filter);
  const drawer = useRef<HTMLElement>(null);
  const denied=useTeamStore(s=>s.deniedModules);
  const primary=useTeamStore(s=>s.roleMetier);
  const available = activeRole ? roleDashboardSections(appRole,roleMetiers,activeRole,denied) : getNavigationSections(appRole, roleMetiers,denied);
  // Keep direct shortcuts in search and in role-specific dashboards.
  const grouped=!activeRole&&!needle;
  const sections=grouped?available.map(section=>({...section,items:section.items
    .filter(item=>!["/redaction?tab=decisions","/redaction?tab=missions"].includes(item.href)
      && !(appRole==="admin"&&item.href==="/collaborateurs"))
    .map(item=>{
      if(item.href==="/redaction?tab=conferences")return {...item,label:"Conférences, décisions et missions"};
      if(item.href==="/collaborateurs?tab=accounts")return {...item,label:"Personnel, comptes et droits"};
      return item;
    })
  })).filter(section=>section.items.length):available;
  const matches=(href:string)=>{
    if(grouped&&href==="/redaction?tab=conferences")return pathname==="/redaction";
    if(grouped&&href==="/collaborateurs?tab=accounts")return pathname==="/collaborateurs";
    return isNavigationItemActive(href,pathname,queryTab);
  };
  const homeHref=activeRole?"/roles/"+activeRole:defaultDashboard(appRole,roleMetiers,primary);
  const visible=needle?sections.map(section=>({...section,items:section.items.filter(item=>clean(section.label+" "+item.label).includes(needle))})).filter(section=>section.items.length):sections;
  useEffect(() => {
    setMobileOpen(false);setFilter("");setGroup(null);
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
  const context=group===""?undefined:sections.find(section=>section.key===group)??current??sections[0];
  const route=JSON.stringify([pathname,queryTab,activeRole]);
  const exit=async()=>{await supabase?.auth.signOut();router.replace("/login")};
  return <>
    <aside className="aos-rail" data-compact={compact} aria-label="Navigation principale">
      <Link className="aos-brand" aria-label="Accueil TV+ AOS" href={homeHref}>TV<span>+</span></Link>
      {compact?<nav>{sections.map(section=>{
       const icon=<NavigationIcon name={section.key==="pilot"?"rapports":section.key}/>;
       return section.items.length===1?<Link key={section.key} title={section.label} aria-label={section.label} href={section.items[0].href} aria-current={matches(section.items[0].href)?"page":undefined}>{icon}</Link>:<button key={section.key} title={section.label} aria-label={section.label} aria-expanded={false} data-current={section.key===current?.key} onClick={()=>{setCompact(false);setGroup(section.key)}}>{icon}</button>
      })}</nav>:<>
      <nav>
       {visible.map(section=><div key={section.key}>
        {section.items.length===1?<Link href={section.items[0].href} aria-current={matches(section.items[0].href)?"page":undefined} onClick={()=>selectLink(section.items[0].href)}>
         <NavigationIcon name={section.key==="pilot"?"rapports":section.key}/>{needle?section.items[0].label:section.label}
        </Link>:<>
        <button type="button" aria-expanded={!!needle||context===section} onClick={()=>{setFilter("");setGroup(!needle&&context===section?"":section.key)}}>
         <NavigationIcon name={section.key==="pilot"?"rapports":section.key}/>{section.label}
        </button>
        {(needle||context===section)&&section.items.map(item=><Link key={item.href} href={item.href} aria-current={matches(item.href)?"page":undefined} onClick={()=>selectLink(item.href)}>{item.label}</Link>)}
        </>}
       </div>)}
       {!visible.length&&<p>Aucun résultat</p>}
      </nav>
      <Link href="/compte">Mon compte</Link></>}
    </aside>
    <header className="os-bar">
      <div className="os-top">
        <button className="os-icon" aria-label="Afficher ou masquer la navigation" aria-expanded={!compact} onClick={()=>setCompact(!compact)}><NavigationIcon name="systeme"/></button>
        <button type="button" className="os-icon mobile-open" aria-label="Ouvrir le menu" aria-expanded={mobileOpen} aria-controls="os-drawer" onClick={()=>setMobileOpen(true)}>☰</button>
        <Link className="os-logo" href={homeHref}><Image src="/tvplus-aos-icon.png" alt="" width={34} height={34} priority/> TV+ AOS</Link>
        <span className="workspace-name">{pathname==="/pilot"?"Pilot":"AOS"} <span>/ {pathname==="/pilot"?"Direction":current?.label||"Accueil"}</span></span>
        <Link className="switch-product" href={pathname==="/pilot"?homeHref:"/pilot"}>{pathname==="/pilot"?"TV+ AOS":"TV+ Pilot"} ↗</Link>
        <input type="search" className="aos-search" aria-label="Rechercher un espace" placeholder="Rechercher un espace…" value={filter} onChange={e=>{setCompact(false);setFilter(e.target.value)}}/>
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
        {!visible.length&&<p role="status">Aucun outil trouvé.</p>}
        {visible.map(section=>{
          const open=!!needle||(expanded?.route===route?expanded.key===section.key:context?.key===section.key);
          return <section key={section.key}><button type="button" aria-expanded={open} onClick={()=>setExpanded({route,key:open?null:section.key})}>
            <NavigationIcon name={section.key}/>{section.label}<span aria-hidden="true">{open?"−":"+"}</span></button>
            {open&&section.items.map(item=><Link key={item.href} href={item.href} aria-current={matches(item.href)?"page":undefined} onClick={()=>{setGroup(section.key);selectLink(item.href)}}>{item.label}</Link>)}
          </section>
        })}
      </aside>
    </>}
  </>;
}
