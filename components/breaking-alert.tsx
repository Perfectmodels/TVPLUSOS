"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {authenticatedRequest} from "@/lib/api-client";
import {useNewsroomRealtime} from "@/lib/use-newsroom-realtime";
import css from "./antenna-studio.module.css";
type Alert={id:string;title:string;detail:string;severity:string;created_at:string};
export function BreakingAlert({userId}:{userId:string}){
 const [alerts,setAlerts]=useState<Alert[]>([]);
 const [seen,setSeen]=useState<string[]>([]);
 const [ready,setReady]=useState(false);
 const dialog=useRef<HTMLDialogElement>(null);
 const pending=useRef(false);
 const key="tvos-antenna-alerts:"+userId;
 useEffect(()=>{try{const value=JSON.parse(sessionStorage.getItem(key)||"[]");if(Array.isArray(value))setSeen(value.filter(x=>typeof x==="string").slice(-200));}catch{}setReady(true)},[key]);
 const load=useCallback(async()=>{if(pending.current)return;pending.current=true;try{const r=await authenticatedRequest("/api/production/alerts/active") as {alerts:Alert[]};setAlerts(r.alerts);}catch{/* Existing alert stays visible. */}finally{pending.current=false}},[]);
 useNewsroomRealtime(load,["production_alerts"]);
 useEffect(()=>{void load();const timer=window.setInterval(()=>{if(!document.hidden)void load()},45000);const focus=()=>void load();window.addEventListener("focus",focus);return()=>{clearInterval(timer);window.removeEventListener("focus",focus)}},[load]);
 const alert=ready?alerts.filter(a=>a.severity==="urgent"&&!seen.includes(a.id)).sort((a,b)=>Date.parse(a.created_at)-Date.parse(b.created_at))[0]:undefined;
 useEffect(()=>{const el=dialog.current;if(!el)return;if(alert&&!el.open)el.showModal();if(!alert&&el.open)el.close();},[alert]);
 function acknowledge(){if(!alert)return;const next=[...seen,alert.id].slice(-200);setSeen(next);try{sessionStorage.setItem(key,JSON.stringify(next))}catch{}}
 return <dialog ref={dialog} className={css.alertDialog} aria-modal="true" aria-labelledby="breaking-alert-title" onCancel={e=>{e.preventDefault();acknowledge()}}>{alert&&<><header><span className={css.redDot}/> Alerte info <small>Priorité antenne</small></header><div><p className={css.kicker}>{new Date(alert.created_at).toLocaleString("fr-FR",{timeZone:"Africa/Libreville"})}</p><h2 id="breaking-alert-title">{alert.title}</h2><p className={css.alertText}>{alert.detail||"Consultez la rédaction pour les détails."}</p><footer><span>Le chronomètre antenne continue.</span><button className={css.ack} onClick={acknowledge} autoFocus>Prendre connaissance</button></footer></div></>}</dialog>;
}
