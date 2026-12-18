"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {authenticatedRequest} from "@/lib/api-client";
import styles from "./team-comms.module.css";

type Item={id:string;author:string;sender:string;created_at:string;body:string;title:string;edition:string;state:"pending"|"sent"|"rejected"};
type Feed={items:Item[];reviewer:boolean};
const names={general:"Général",terrain:"Rédaction et terrain",studio:"Production et régie",alert:"Alerte info"};
type Room=keyof typeof names;
const endpoint="/api/team-comms";

export function TeamComms({userId,reviewer}:{userId:string;reviewer:boolean}){
 const [room,setRoom]=useState<Room>("general");
 const [open,setOpen]=useState(false);
 const [feeds,setFeeds]=useState<Partial<Record<Room,Feed>>>({});
 const [draft,setDraft]=useState({general:"",terrain:"",studio:"",alert:""});
 const [title,setTitle]=useState(""),[edition,setEdition]=useState("");
 const [busy,setBusy]=useState(false),[note,setNote]=useState(""),[offline,setOffline]=useState(false);
 const panel=useRef<HTMLDialogElement>(null),log=useRef<HTMLDivElement>(null);
 const follow=useRef(true),version=useRef(0);
 const alert=room==="alert",feed=feeds[room];
 const pending=feeds.alert?.items.filter(m=>m.state==="pending").length||0;
 const refresh=useCallback(async()=>{
   if(!open&&!reviewer)return;
   const seq=++version.current;
   const target=open?room:"alert";
   try{
    const data=await authenticatedRequest(endpoint+"?room="+target) as Feed;
    if(seq!==version.current)return;
    setFeeds(old=>({...old,[target]:data}));
    setOffline(false);
   }catch{if(seq===version.current)setOffline(true)}
 },[room,open,reviewer]);
 useEffect(()=>{
   void refresh();
   const tick=()=>{if(!document.hidden)void refresh()};
   const timer=setInterval(tick,open?3500:12000);
   window.addEventListener("focus",tick);
   return()=>{version.current++;clearInterval(timer);window.removeEventListener("focus",tick)};
 },[open,refresh]);
 const last=feed?.items[feed.items.length-1]?.id;
 useEffect(()=>{
   const el=log.current;
   if(open&&el&&follow.current)el.scrollTop=alert?0:el.scrollHeight;
 },[open,room,last,alert]);
 function show(next:Room){
   setRoom(next);setOpen(true);setNote("");follow.current=true;
   if(!panel.current?.open)panel.current?.showModal();
 }
 async function send(decision?:"send"|"reject",id?:string){
   if(busy)return;
   setBusy(true);setNote("");
   try{
     await authenticatedRequest(endpoint,{method:"POST",body:JSON.stringify(decision?{decision,id}:{room,body:draft[room],title,edition})});
     if(!decision){
       setDraft(old=>({...old,[room]:""}));follow.current=true;
       if(alert){setTitle("");setNote("Proposition transmise pour validation.")}
     }else setNote(decision==="send"?"Alerte transmise aux postes habilités.":"Proposition écartée.");
     await refresh();
   }catch(e){setNote(e instanceof Error?e.message:"Envoi impossible.")}
   finally{setBusy(false)}
 }
 return <>
  <div className={styles.dock}>
    <button type="button" onClick={()=>show(alert?"general":room)}>Chat équipes</button>
    <button type="button" onClick={()=>show("alert")}>Alerte info {reviewer&&pending>0?"· "+pending:""}</button>
  </div>
  <dialog className={styles.panel} ref={panel} aria-label="Communication interne" onClose={()=>setOpen(false)}>
   <header><strong>{alert?"Alerte info":"Chat équipes"}</strong><button type="button" aria-label="Fermer" onClick={()=>panel.current?.close()}>×</button></header>
   <select aria-label="Choisir un salon" disabled={busy} value={room} onChange={e=>show(e.target.value as Room)}>
    {Object.entries(names).map(([key,label])=><option key={key} value={key}>{label}</option>)}
   </select>
   <small>{alert?"Après validation, tous les postes antenne habilités reçoivent une fenêtre interne. Aucun envoi au public.":"Salon ouvert à tous les collaborateurs connectés."}</small>
   {offline&&<p role="alert">Synchronisation interrompue. Nouvelle tentative automatique.</p>}
   <div key={room} className={styles.log} ref={log} role="log" onScroll={e=>{const el=e.currentTarget;follow.current=alert?el.scrollTop<40:el.scrollHeight-el.scrollTop-el.clientHeight<60}}>
    {!feed&&!offline&&"Chargement…"}
    {feed&&!feed.items.length&&(alert?"Aucune proposition.":"Lancez la discussion.")}
    {feed?.items.map(m=><article key={m.id} data-own={m.author===userId}>
     <small>{m.sender} · {new Date(m.created_at).toLocaleString("fr-FR",{timeZone:"Africa/Libreville",dateStyle:"short",timeStyle:"short"})}</small>
     {alert&&<strong>{m.edition} · {m.title}</strong>}
     <p>{m.body}</p>
     {alert&&<small>{{pending:"À valider",sent:"Transmise",rejected:"Écartée"}[m.state]}</small>}
     {alert&&reviewer&&feed.reviewer&&m.state==="pending"&&<div>
      <button disabled={busy} onClick={()=>void send("send",m.id)}>Valider et alerter</button>
      <button disabled={busy} onClick={()=>void send("reject",m.id)}>Écarter</button>
     </div>}
    </article>)}
   </div>
   <form onSubmit={e=>{e.preventDefault();void send()}}>
    {alert&&<>
     <input required disabled={busy} aria-label="Émission" placeholder="Émission en cours" maxLength={100} value={edition} onChange={e=>setEdition(e.target.value)}/>
     <input required disabled={busy} aria-label="Titre de l’alerte" placeholder="Titre de l’alerte" maxLength={120} value={title} onChange={e=>setTitle(e.target.value)}/>
    </>}
    <textarea required disabled={busy} aria-label="Message" placeholder={alert?"Faits et source à vérifier…":"Votre message…"} maxLength={800} rows={2} value={draft[room]} onChange={e=>setDraft({...draft,[room]:e.target.value})}/>
    {note&&<p role="status">{note}</p>}
    <button disabled={busy||!draft[room].trim()||alert&&(!title.trim()||!edition.trim())}>{busy?"Envoi…":alert?"Soumettre à validation":"Envoyer"}</button>
   </form>
  </dialog>
 </>;
}