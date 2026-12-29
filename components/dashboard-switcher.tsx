"use client";
import Link from "next/link";
import {usePathname,useRouter} from "next/navigation";
import {useTransition} from "react";
import {dashboardOptions,roleFromPath} from "@/lib/dashboard-navigation";
import {SERVICES,ROLE_CATALOG} from "@/lib/role-catalog";
import type {RoleKey} from "@/lib/types";
import {useTeamStore} from "@/lib/store";
import styles from "./dashboard-switcher.module.css";

export function DashboardSwitcher({activeRole}:{activeRole:RoleKey|null}){
 const pathname=usePathname(),router=useRouter();
 const appRole=useTeamStore(s=>s.appRole),roles=useTeamStore(s=>s.roleMetiers);
 const [pending,startTransition]=useTransition();
 const options=dashboardOptions(appRole,roles);
 if(!options.length)return null;
 const current=pathname==="/pilot"?pathname:activeRole?"/roles/"+activeRole:options.some(o=>o.href===pathname)?pathname:"";
 const active=options.find(o=>o.href===current);
 return <section className={styles.switcher} aria-label="Navigation entre tableaux de bord">
   <div className={styles.icon} aria-hidden="true"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg></div>
   <div className={styles.selection}><label htmlFor="dashboard-switcher">Changer de tableau de bord</label>
    <select id="dashboard-switcher" value={current} onChange={e=>{const href=e.target.value;if(options.some(o=>o.href===href))startTransition(()=>router.push(href))}}>
      <option value="" disabled>Choisir un espace de travail</option>
      {SERVICES.map(service=>{const list=options.filter(o=>{const role=roleFromPath(o.href);return role&&ROLE_CATALOG[role].service===service.key});return list.length?<optgroup key={service.key} label={service.label}>{list.map(o=><option key={o.href} value={o.href}>{o.label}</option>)}</optgroup>:null})}<optgroup label="Services communs et administration">{options.filter(o=>!roleFromPath(o.href)).map(o=><option key={o.href} value={o.href}>{o.label}</option>)}</optgroup>
    </select>
   </div>
   <div className={styles.status} aria-live="polite">{pending?"Ouverture de l’espace…":activeRole&&appRole==="admin"?"Vue métier · compte administrateur":active?.label??"Espaces de travail"}</div>
   {active&&pathname!==active.href&&<Link className={styles.link} href={active.href}>Retour au tableau de bord</Link>}
   {appRole==="admin"&&activeRole&&<Link className={styles.link} href="/dashboard">Administration générale</Link>}
 </section>
}
