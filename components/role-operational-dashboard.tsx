"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import Link from "next/link";
import {authenticatedRequest} from "@/lib/api-client";
import {useNewsroomRealtime} from "@/lib/use-newsroom-realtime";
import type {RoleKey} from "@/lib/types";
import css from "./role-operational-dashboard.module.css";
type Metric={key:string;label:string;value:number|null;hint:string;href?:string;taskType?:string};
type Snapshot={date:string;generatedAt:string;metrics:Metric[]};
export function RoleOperationalDashboard({role,refreshKey,allowedPaths,onFilter}:{role:RoleKey;refreshKey:number;allowedPaths:string[];onFilter:(type:string)=>void}){
 const [data,setData]=useState<Snapshot|null>(null),[busy,setBusy]=useState(true),[error,setError]=useState("");
 const request=useRef(0);
 const load=useCallback(async()=>{const token=++request.current;setBusy(true);setError("");try{const r=await authenticatedRequest("/api/dashboard/"+encodeURIComponent(role),{feedback:false}) as Snapshot;if(!Array.isArray(r.metrics)||!r.metrics.every(m=>typeof m.key==="string"&&(m.value===null||typeof m.value==="number"&&Number.isFinite(m.value))))throw Error("Indicateurs invalides.");if(token===request.current)setData(r);}catch(e){if(token===request.current){setData(null);setError(e instanceof Error?e.message:"Indicateurs indisponibles.");}}finally{if(token===request.current)setBusy(false);}},[role]);
 useEffect(()=>{void load();return()=>{++request.current}},[load,refreshKey]);
 useNewsroomRealtime(()=>void load(),["workspace_items","newsroom_items","production_subjects","production_conductors","production_guests","editorial_publications","editorial_archives"]);
 const metrics=data?.metrics??[],operational=metrics.filter(m=>!m.key.startsWith("task:")&&!["open","progress","overdue","completed"].includes(m.key)),tasks=metrics.filter(m=>m.key.startsWith("task:")),summary=metrics.filter(m=>["open","progress","overdue","completed"].includes(m.key));
 const value=(m:Metric)=>m.value===null?"—":m.value.toLocaleString("fr-FR");
 return <section className={css.dashboard} aria-label="Indicateurs métier">
 <header className={css.head}><div><small>TV+ AOS · Poste de travail</small><h2>Votre activité</h2><p>{data?new Date(data.date+"T12:00:00+01:00").toLocaleDateString("fr-FR",{dateStyle:"full",timeZone:"Africa/Libreville"}):"Journée en cours"}{data?" · Actualisé à "+new Date(data.generatedAt).toLocaleTimeString("fr-FR",{hour:"2-digit",minute:"2-digit",timeZone:"Africa/Libreville"}):""}</p></div><button type="button" onClick={()=>void load()} disabled={busy}>{busy?"Actualisation…":"Actualiser"}</button></header>
 {error&&<p role="alert" className={css.error}>{error}</p>}{busy&&!data&&<p role="status" className={css.muted}>Chargement des indicateurs…</p>}
 {!!operational.length&&<div className={css.cards}>{operational.map(m=><div className={css.metric} key={m.key}><span>{m.label}</span><strong>{value(m)}</strong><small>{m.value===null?"Indisponible":m.hint}</small>{m.href&&allowedPaths.includes(m.href)&&<Link href={m.href}>Ouvrir ↗</Link>}</div>)}</div>}
 {!!summary.length&&<div className={css.summary}>{summary.map(m=><div key={m.key} data-alert={m.key==="overdue"&&!!m.value}><small>{m.label}</small><strong>{value(m)}</strong></div>)}</div>}
 {!!tasks.length&&<div className={css.work}><h3>Activité par type de tâche</h3><p>Les nombres correspondent aux tâches ouvertes de cet espace métier.</p><div className={css.cards}>{tasks.map(m=><button key={m.key} className={css.task} type="button" onClick={()=>m.taskType&&onFilter(m.taskType)}><span>{m.label}</span><strong>{value(m)}</strong><small>{m.value===null?"Indisponible":"Voir les tâches →"}</small></button>)}</div></div>}
 </section>
}
