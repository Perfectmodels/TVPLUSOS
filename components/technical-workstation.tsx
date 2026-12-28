"use client";
import {useCallback,useEffect,useState} from "react";
import {authenticatedRequest} from "@/lib/api-client";
import css from "./role-workstation.module.css";
type Snapshot={checkedAt:string;services:{label:string;state:string;detail:string}[];incidents:number|null};
export function TechnicalWorkstation(){
 const [snapshot,setSnapshot]=useState<Snapshot|null>(null),[busy,setBusy]=useState(true),[error,setError]=useState("");
 const check=useCallback(async()=>{setBusy(true);setError("");try{const data=await authenticatedRequest("/api/dashboard/technical-status",{feedback:false}) as Snapshot;if(!Array.isArray(data.services))throw Error("Données invalides.");setSnapshot(data)}catch(e){setSnapshot(null);setError(e instanceof Error?e.message:"Contrôle indisponible")}finally{setBusy(false)}},[]);
 useEffect(()=>{void check()},[check]);
 return <section className={css.manager}><div className={css.sectionTitle}><div><h2>État des services numériques</h2><p className={css.muted}>Contrôles en lecture seule, aucun accès aux secrets de configuration.</p></div><button disabled={busy} onClick={()=>void check()}>{busy?"Vérification…":"Vérifier les services"}</button></div>{error&&<p role="alert" className={css.error}>{error}</p>}{snapshot&&<><p className={css.muted}>Dernier contrôle : {new Date(snapshot.checkedAt).toLocaleString("fr-FR",{timeZone:"Africa/Libreville"})} · Incidents ouverts : {snapshot.incidents??"Indisponible"}</p><div className={css.managerList}>{snapshot.services.map(service=><article key={service.label} className={css.managerRow}><div><strong>{service.label}</strong><small>{service.detail}</small></div><span className={service.state==="accessible"?"text-emerald-700 font-semibold":service.state==="attention"?"text-red-700 font-semibold":"text-slate-600"}>{service.state==="accessible"?"Accessible":service.state==="attention"?"À vérifier":"Non vérifié"}</span></article>)}</div></>}</section>;
}
