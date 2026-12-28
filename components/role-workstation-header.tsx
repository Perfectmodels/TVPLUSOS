"use client";
import Link from "next/link";
import type {RoleKey} from "@/lib/types";
import {ROLE_CATALOG,serviceLabel,supervisorLabel} from "@/lib/role-catalog";
import type {NavigationItem} from "@/lib/navigation";
import css from "./role-workstation.module.css";
export function RoleWorkstationHeader({role,tools,onCreate}:{role:RoleKey;tools:NavigationItem[];onCreate?:()=>void}){
 const config=ROLE_CATALOG[role];
 return <header className={css.hero}><div className={css.heroMain}><p className={css.kicker}>TV+ AOS <span> / </span>{serviceLabel(role)}</p><h1>{config.label}</h1><p>{config.description}</p><div className={css.meta}><span>{new Intl.DateTimeFormat("fr-FR",{dateStyle:"full",timeZone:"Africa/Libreville"}).format(new Date())}</span><span>Rattachement : {supervisorLabel(role)}</span></div></div><div className={css.heroActions}>{tools[0]&&<Link className={css.mainAction} href={tools[0].href}>{tools[0].label} <span aria-hidden="true">→</span></Link>}{onCreate&&<button type="button" onClick={onCreate}>+ Nouvelle tâche</button>}</div></header>
}
