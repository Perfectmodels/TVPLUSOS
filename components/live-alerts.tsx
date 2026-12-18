"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {authenticatedRequest} from "@/lib/api-client";
import {useNewsroomRealtime} from "@/lib/use-newsroom-realtime";
import css from "./antenna-studio.module.css";

type Snapshot={auto:boolean;fault:boolean;control:boolean;review:boolean;
 alerts:{id:string;title:string;detail:string;severity:string}[];
 pending:{id:string;title:string;body:string;sender:string}[]};

export function LiveAlerts({id,control,review,active,closed}:{id:string;control:boolean;review:boolean;active:boolean;closed:boolean}){
 const path="/api/production/conductors/"+encodeURIComponent(id)+"/air";
 const [data,setData]=useState<Snapshot>(),[stale,setStale]=useState(false);
 const [title,setTitle]=useState(""),[body,setBody]=useState(""),[compose,setCompose]=useState(false);
 const [busy,setBusy]=useState(false),[notice,setNotice]=useState("");
 const request=useRef(0);
 const refresh=useCallback(async()=>{
  const n=++request.current;
  try{
    const r=await authenticatedRequest(path,{feedback:false}) as Snapshot;
    if(n===request.current){setData(r);setStale(false)}
  }catch{if(n===request.current)setStale(true)}
 },[path]);
 useEffect(()=>{
   void refresh();
   const timer=setInterval(()=>{if(!document.hidden)void refresh()},4000);
   return()=>{clearInterval(timer);request.current++};
 },[refresh,active]);
 useNewsroomRealtime(refresh,["production_alerts","production_live_events"]);
 const direct=review&&data?.review;
 async function post(payload:object,kind:"mode"|"alert"|"review"){
   if(busy)return;
   setBusy(true);setNotice("");
   try{
     await authenticatedRequest(kind==="review"?"/api/team-comms":path,{method:"POST",body:JSON.stringify(payload)});
     if(kind==="alert"){setTitle("");setBody("");setCompose(false);setNotice(direct?"Alerte envoyée à l’équipe.":"Proposition transmise.")}
     await refresh();
   }catch(e){setNotice(e instanceof Error?e.message:"Action non confirmée.")}
   finally{setBusy(false)}
 }
 return <section className={css.airAlerts} aria-label="Alertes du direct">
 <div className={css.airLine}><h2>Alertes info · {data?.alerts.length??"—"}</h2>
 {!closed&&<button disabled={!data||busy} onClick={()=>setCompose(!compose)}>{compose?"Replier":direct?"+ Créer":"+ Proposer"}</button>}</div>
 {active&&data&&<div className={css.airLine}>
 <span>{data.auto?"Enchaînement automatique":"Enchaînement manuel"}</span>
 {control&&data.control&&<button disabled={busy||stale} onClick={()=>void post({auto:!data.auto},"mode")}>{data.auto?"Passer en manuel":"Activer l’auto"}</button>}</div>}
 {data?.fault&&<p role="alert">Transition interrompue. Reprenez la main en régie.</p>}
 {stale&&<p role="alert">Actualisation des alertes interrompue.</p>}
 {notice&&<p role="status">{notice}</p>}
 {compose&&!closed&&<form onSubmit={e=>{e.preventDefault();void post({title,body,direct:!!direct},"alert")}}>
 <input aria-label="Titre de l’alerte" placeholder="Titre de l’alerte" disabled={busy} required maxLength={120} value={title} onChange={e=>setTitle(e.target.value)}/>
 <textarea aria-label="Texte de l’alerte" placeholder="Texte pour le présentateur" disabled={busy} required maxLength={800} value={body} onChange={e=>setBody(e.target.value)}/>
 <button disabled={busy||!body.trim()||!title.trim()}>{direct?"Envoyer aux postes de cette édition":"Soumettre à validation"}</button>
 </form>}
 <div className={css.airFeed} aria-live="polite">
 {data?.pending.map(p=><article key={p.id}><small>À valider · {p.sender}</small><h3>{p.title}</h3><p>{p.body}</p>
 {direct&&!closed&&<div className={css.airLine}><button disabled={busy} onClick={()=>void post({decision:"send",id:p.id},"review")}>Valider et alerter</button><button disabled={busy} onClick={()=>void post({decision:"reject",id:p.id},"review")}>Écarter</button></div>}</article>)}
 {data?.alerts.map(a=><article key={a.id} data-urgent={a.severity==="urgent"}><h3>{a.title}</h3><p>{a.detail}</p></article>)}
 {data&&!data.pending.length&&!data.alerts.length&&<p>Aucune alerte en cours</p>}
 </div></section>
}