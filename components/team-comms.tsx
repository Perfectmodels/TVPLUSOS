"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {authenticatedRequest} from "@/lib/api-client";
import styles from "./team-comms.module.css";

type Item={id:string;author:string;sender:string;created_at:string;body:string;title:string;edition:string;state:"pending"|"sent"|"rejected"};
type Feed={closed?:boolean;items:Item[];reviewer:boolean};
const names={general:"Général",terrain:"Rédaction et terrain",studio:"Production et régie",alert:"Propositions d’alerte",direct:"Créer une alerte interne",edition:"Discussion de l’édition"};
type Room=keyof typeof names;
const endpoint="/api/team-comms";

export function TeamComms({userId,reviewer,liveScreen}:{liveScreen:boolean;userId:string;reviewer:boolean}){
 const [conductor,setConductor]=useState("");
 const [severity,setSeverity]=useState("attention");
 const [room,setRoom]=useState<Room>("general");
 const [open,setOpen]=useState(false);
 const [feeds,setFeeds]=useState<Partial<Record<Room,Feed>>>({});
 const [draft,setDraft]=useState<Record<string,string>>({});
 const [titles,setTitles]=useState<Record<string,string>>({}),[edition,setEdition]=useState("");
 const [busy,setBusy]=useState(false),[note,setNote]=useState(""),[offline,setOffline]=useState(false);
 const panel=useRef<HTMLDialogElement>(null),log=useRef<HTMLDivElement>(null);
 const follow=useRef(true),version=useRef(0);
 const direct=room==="direct", scoped=room==="edition",alert=room==="alert"||direct;
 const draftKey=scoped?"edition:"+conductor:room;
 const title=titles[room]||"";
 const setTitle=(value:string)=>setTitles(old=>({...old,[room]:value}));
 const message=draft[draftKey]||"";
 const feed=feeds[direct?"alert":room];
 const chatPath="/api/production/conductors/"+encodeURIComponent(conductor)+"/chat";
 const pending=feeds.alert?.items.filter(m=>m.state==="pending").length||0;
 const refresh=useCallback(async()=>{
   if(!open&&(!reviewer||liveScreen))return;
   const seq=++version.current;
   const target=open&&!direct?room:"alert";
   try{
    let data:Feed;
    if(target==="edition"){
      const result=await authenticatedRequest(chatPath,{feedback:false}) as {messages:(Item&{author_name:string})[];closed:boolean};
      data={reviewer:false,closed:result.closed,items:result.messages.map(m=>({...m,sender:m.author_name}))};
    }else data=await authenticatedRequest(endpoint+"?room="+target,{feedback:false}) as Feed;
    if(seq!==version.current)return;
    setFeeds(old=>({...old,[target]:data}));
    setOffline(false);
   }catch{if(seq===version.current)setOffline(true)}
 },[room,open,reviewer,direct,chatPath,liveScreen]);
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
 useEffect(()=>{
   function launch(event:Event){
     const detail=(event as CustomEvent<{id?:string;direct?:boolean}>).detail;
     if(busy||!detail)return;
     if(detail.id){
       version.current++;
       setFeeds(old=>({...old,edition:undefined}));
       setConductor(detail.id);show("edition");
     }else show(detail.direct&&reviewer?"direct":"alert");
   }
   window.addEventListener("aos:communication",launch);
   return()=>window.removeEventListener("aos:communication",launch);
 },[busy,reviewer]);
 function show(next:Room){
   setRoom(next);setOpen(true);setNote("");follow.current=true;
   if(!panel.current?.open)panel.current?.showModal();
 }
 async function send(decision?:"send"|"reject",id?:string){
   if(busy)return;
   setBusy(true);setNote("");
   try{
     const url=decision?endpoint:scoped?chatPath:direct?"/api/production/alerts":endpoint;
     const payload=decision?{decision,id}:scoped?{body:message}:direct?{title,detail:message,severity}:room==="alert"?{room,body:message,title,edition}:{room,body:message};
     await authenticatedRequest(url,{method:"POST",body:JSON.stringify(payload)});
     if(direct||decision==="send")window.dispatchEvent(new Event("aos:alerts-updated"));
     if(!decision){
       setDraft(old=>({...old,[draftKey]:""}));follow.current=true;
       if(direct){setTitle("");setSeverity("attention");setNote("Alerte interne créée.");}
       else if(alert){setTitle("");setNote("Proposition transmise pour validation.")}
     }else setNote(decision==="send"?"Alerte transmise aux postes habilités.":"Proposition écartée.");
     await refresh();
   }catch(e){setNote(e instanceof Error?e.message:"Envoi impossible.")}
   finally{setBusy(false)}
 }
 return <>
  <div className={styles.dock}>
    <button type="button" onClick={()=>show(alert||scoped?"general":room)}>Chat équipes</button>
    {!liveScreen&&reviewer&&pending>0&&<button type="button" onClick={()=>show("alert")}>À valider · {pending}</button>}
  </div>
  <dialog className={styles.panel} ref={panel} aria-label="Communication interne" onClose={()=>{setOpen(false);setConductor("");if(scoped)setRoom("general")}}>
   <header><strong>{alert?"Alerte info":"Chat équipes"}</strong><button type="button" aria-label="Fermer" onClick={()=>panel.current?.close()}>×</button></header>
   <select aria-label="Choisir un salon" disabled={busy} value={room} onChange={e=>show(e.target.value as Room)}>
    {Object.entries(names).filter(([k])=>k==="edition"?!!conductor:k==="direct"?reviewer&&!liveScreen:k!=="alert"||!liveScreen).map(([key,label])=><option key={key} value={key}>{label}</option>)}
   </select>
   <small>{scoped?"Discussion privée de l’édition sélectionnée.":direct?"Envoi interne immédiat. Seule une alerte urgente ouvre une fenêtre.":alert?"Après validation, tous les postes antenne habilités reçoivent une fenêtre interne. Aucun envoi au public.":"Salon ouvert à tous les collaborateurs connectés."}</small>
   {offline&&<p role="alert">Synchronisation interrompue. Nouvelle tentative automatique.</p>}
   <div key={room} className={styles.log} ref={log} role="log" onScroll={e=>{const el=e.currentTarget;follow.current=alert?el.scrollTop<40:el.scrollHeight-el.scrollTop-el.clientHeight<60}}>
    {direct?<article><small>Aperçu interne · {severity==="urgent"?"Urgent":"À suivre"}</small><strong>{title}</strong><p>{message}</p></article>:<>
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
    </>}
   </div>
   {scoped&&feed?.closed?<p>Discussion clôturée.</p>:<form onSubmit={e=>{e.preventDefault();void send()}}>
    {alert&&<>
     {direct?<select aria-label="Priorité" disabled={busy} value={severity} onChange={e=>setSeverity(e.target.value)}><option value="attention">À suivre</option><option value="urgent">Urgent · fenêtre antenne</option></select>:<input required disabled={busy} aria-label="Émission" placeholder="Émission en cours" maxLength={100} value={edition} onChange={e=>setEdition(e.target.value)}/>}
     <input required disabled={busy} aria-label="Titre de l’alerte" placeholder="Titre de l’alerte" maxLength={120} value={title} onChange={e=>setTitle(e.target.value)}/>
    </>}
    <textarea required={!direct} disabled={busy} aria-label="Message" placeholder={direct?"Détails complémentaires":alert?"Faits et source à vérifier…":"Votre message…"} maxLength={direct||scoped?1000:800} rows={2} value={message} onChange={e=>setDraft({...draft,[draftKey]:e.target.value})}/>
    {note&&<p role="status">{note}</p>}
    <button disabled={busy||(scoped&&!feed)||(!direct&&!message.trim())||(alert&&!title.trim())||(room==="alert"&&!edition.trim())}>{busy?"Envoi…":direct?severity==="urgent"?"Envoyer l’alerte urgente":"Créer l’alerte":alert?"Soumettre à validation":"Envoyer"}</button>
   </form>}
  </dialog>
 </>;
}