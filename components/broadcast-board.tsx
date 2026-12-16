"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { authenticatedRequest } from "@/lib/api-client";
import { plannedSeconds } from "@/lib/show-catalog";
import { at, cleanTitle, readKind } from "@/lib/rundown";
import { isSubjectType } from "@/lib/production";
import styles from "./broadcast-board.module.css";

type Edition={id:string;name:string;air_date:string};
type Detail={conductor:{name:string;planned_start?:string|null;planned_duration_seconds?:number|null;workflow_state?:string;presenter_name?:string};subjects:{id:string;title:string;subject_type:string;duration_seconds:number;live_state:string;workflow_state:string;position:number;responsible_name?:string|null;jri_name?:string|null;actual_duration_seconds?:number|null;block_title?:string|null}[]};
type Sequence={id:string;title:string;kind:string;seconds:number;offset:number;state:string;responsible:string;actual:number|null;block:string};
type Schedule={editions:Edition[];selected:string|null;target:number;start:string;presenter:string;workflow:string;sequences:Sequence[];count:number|null;alerts:{id:string;title:string;level:string}[]};
const labels:Record<string,string>={en_attente:"À venir",pret:"Prête",antenne:"À l’antenne",termine:"Terminée",saute:"Sautée"};
const editionLabels:Record<string,string>={brouillon:"Brouillon",en_construction:"En construction",a_valider:"À valider",valide:"Validée",modifie:"Modifiée",transfere_antenne:"Transférée à l’antenne",clos:"Clôturée",archive:"Archivée"};
const ready=(s:Sequence)=>s.state==="pret"||s.state==="en_attente";
function duration(raw:number){
 const sec=Math.max(0,Math.floor(raw||0)),h=Math.floor(sec/3600),m=Math.floor(sec/60)%60,s=sec%60;
 return h?h+":"+String(m).padStart(2,"0")+":"+String(s).padStart(2,"0"):String(m).padStart(2,"0")+":"+String(s).padStart(2,"0");
}
function dateLabel(date:string){const d=new Date(date+"T12:00:00Z");return Number.isFinite(d.getTime())?d.toLocaleDateString("fr-FR",{day:"2-digit",month:"short",year:"numeric",timeZone:"Africa/Libreville"}):date;}
function slotLabel(start:string,offset:number){return start?at(start,offset):"+"+duration(offset);}
function tone(kind:string){return ["Générique","Ouverture","Conclusion","Lancement","Titres","Annonce"].includes(kind)?"transition":kind==="Publicité"?"ad":kind==="Reportage"||kind==="Sujet"||kind==="Brève"?"report":kind==="Duplex"?"remote":kind==="Débat"||kind==="Interview"||kind==="Invité plateau"?"talk":"other";}
function normalize(detail:Detail|null):Sequence[]{
 let offset=0;
 return (detail?.subjects??[]).map(s=>{
  const base=isSubjectType(s.subject_type)?s.subject_type:"plateau";
  const seconds=Number.isFinite(s.duration_seconds)?Math.max(0,Math.floor(s.duration_seconds)):0;
  const state=Object.prototype.hasOwnProperty.call(labels,s.live_state)?s.live_state:s.workflow_state==="diffuse"?"termine":"en_attente";
  const row:Sequence={id:s.id,title:cleanTitle(s.title,base),kind:readKind(s.title,base),seconds,offset,state,responsible:s.responsible_name||s.jri_name||"",actual:s.actual_duration_seconds??null,block:s.block_title||""};
  offset+=seconds;return row;
 });
}
export function BroadcastBoard(){
 const [data,setData]=useState<Schedule|null>(null),[edition,choose]=useState(""),[focus,pick]=useState<string|null>(null),[failed,fail]=useState(false),[loading,setLoading]=useState(true),[version,retry]=useState(0),[stamp,setStamp]=useState("");
 const rail=useRef<HTMLDivElement>(null);
 const [edges,setEdges]=useState({left:false,right:false});
 useEffect(()=>{
  let active=true,timer:number|undefined,request:AbortController|undefined;
  let first=true;
  async function read(){
   if(!document.hidden||first){
    first=false;
    request=new AbortController();const signal=request.signal;
    const timeout=window.setTimeout(()=>request?.abort(),25000);
    try{
     const list=await authenticatedRequest("/api/production/conductors",{signal}) as {conductors:Edition[]};
     const selected=list.conductors.find(c=>c.id===edition)??list.conductors[0];
     const [detail,publicData]=await Promise.all([
      selected?authenticatedRequest("/api/production/conductors/"+encodeURIComponent(selected.id),{signal}) as Promise<Detail>:Promise.resolve(null),
      authenticatedRequest("/api/production/public"+(selected?"?edition="+encodeURIComponent(selected.id):""),{signal}).then(r=>r as {messageCount:number|null;alerts:{id:string;title:string;severity:string}[]}).catch(()=>null)
     ]);
     const planned=detail?.conductor.planned_duration_seconds;
     const candidate=detail?.conductor.planned_start?.slice(0,5)||selected?.name.split(" · ")[1]?.slice(0,5)||"";
     const start=/^([01]\d|2[0-3]):[0-5]\d$/.test(candidate)?candidate:"";
     const result:Schedule={editions:list.conductors,selected:selected?.id??null,target:typeof planned==="number"&&planned>0?planned:selected?plannedSeconds(selected.name)??0:0,start,presenter:detail?.conductor.presenter_name??"",workflow:detail?.conductor.workflow_state??"",sequences:normalize(detail),count:publicData?.messageCount??null,alerts:publicData?.alerts.map(a=>({id:a.id,title:a.title,level:a.severity}))??[]};
     if(active){setData(result);setStamp(new Date().toLocaleTimeString("fr-FR",{timeZone:"Africa/Libreville"}));fail(false);}
    }catch{if(active)fail(true);}
    finally{window.clearTimeout(timeout);if(active)setLoading(false);}
   }
   if(active)timer=window.setTimeout(read,30000);
  }
  void read();return()=>{active=false;request?.abort();window.clearTimeout(timer)};
  // Refresh the selected edition only; periodic refresh preserves the last good response.
 },[edition,version]);
 const rows=data?.sequences??[];
 const live=rows.find(s=>s.state==="antenne");
 const closed=data?.workflow==="clos"||data?.workflow==="archive";
 const next=closed?undefined:rows.slice(live?rows.indexOf(live)+1:0).find(ready);
 const current=rows.find(s=>s.id===focus)??live??next??rows[0];
 const total=rows.reduce((sum,s)=>sum+s.seconds,0),target=data?.target??0,delta=target-total;
 const completed=rows.filter(s=>s.state==="termine"||s.state==="saute").length;
 const selected=data?.editions.find(e=>e.id===data.selected);
 useEffect(()=>{
  const el=rail.current;if(!el)return;
  const update=()=>setEdges({left:el.scrollLeft>2,right:el.scrollLeft+el.clientWidth<el.scrollWidth-2});
  update();el.addEventListener("scroll",update,{passive:true});const ro=typeof ResizeObserver!=="undefined"?new ResizeObserver(update):null;ro?.observe(el);
  return()=>{el.removeEventListener("scroll",update);ro?.disconnect()};
 },[data?.selected,rows.length,loading]);
 function selectSequence(id:string){
  pick(id);
  const el=rail.current;const card=Array.from(el?.querySelectorAll<HTMLElement>("[data-sequence-id]")??[]).find(item=>item.dataset.sequenceId===id);
  if(el&&card){
   const bounds=el.getBoundingClientRect(),item=card.getBoundingClientRect();
   if(item.left<bounds.left||item.right>bounds.right)el.scrollBy({left:item.left-bounds.left-(el.clientWidth-card.clientWidth)/2,behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"});
  }
 }
 function move(dir:number){const el=rail.current;if(el)el.scrollBy({left:dir*Math.max(210,el.clientWidth*.75),behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"});}
 const showEdition=(id:string)=>{choose(id);pick(null);setLoading(true);fail(false);};
 return <section className={styles.board} aria-label="Émissions et conducteurs">
  <header className={styles.header}><div><span className={styles.eyebrow}>TV+ Afrique · Production</span><h2>Émissions et conducteurs</h2><p>{stamp?"Actualisé à "+stamp:"Chargement du conducteur"} · Libreville</p></div><div className={styles.controls}>
   <button type="button" className={styles.iconButton} aria-label="Actualiser le conducteur" title="Actualiser" disabled={loading} onClick={()=>{setLoading(true);retry(v=>v+1)}}>↻</button>
   <select aria-label="Conducteur" value={edition} disabled={!data||loading} onChange={e=>showEdition(e.target.value)}><option value="">Dernière édition</option>{data?.editions.map(e=><option key={e.id} value={e.id}>{dateLabel(e.air_date)} · {e.name}</option>)}</select></div></header>
  {failed&&<div className={styles.warning} role="status">{data?"Actualisation indisponible. Dernières données reçues affichées, états non garantis.":"Le conducteur est indisponible."} <button type="button" onClick={()=>{setLoading(true);retry(v=>v+1)}}>Réessayer</button></div>}
  {loading&&<p className={styles.loading} role="status">Chargement de l’édition…</p>}
  {!loading&&!data&&<Link className={styles.primary} href="/production/conducteurs">Ouvrir les conducteurs</Link>}
  {data&&!loading&&(data.selected?<><div className={styles.edition}><div><p>{selected?dateLabel(selected.air_date):""}{data.start?" · "+data.start:""}{data.presenter?" · "+data.presenter:""}</p><h3>{selected?.name.split(" · ")[0]??"Édition"}</h3>{selected?.name.split(" · ").slice(1).length? <p>{selected.name.split(" · ").slice(1).join(" · ")}</p>:null}</div><div className={styles.editionActions}><span className={styles.editionStatus}>{editionLabels[data.workflow]??"Édition enregistrée"}</span><Link className={styles.primary} href={"/production/conducteurs?edition="+encodeURIComponent(data.selected)}>Ouvrir le conducteur <span aria-hidden="true">↗</span></Link></div></div>
   <div className={styles.metrics}>
    <div><span>Séquences</span><strong>{rows.length}</strong><small>{completed} traitée(s)</small></div>
    <div><span>Durée du conducteur</span><strong>{duration(total)}</strong><small>{target>0?"Cible : "+duration(target):"Cible non définie"}</small></div>
    <div><span>{target>0&&delta<0?"Dépassement":"Temps disponible"}</span><strong className={target>0&&delta<0?styles.danger:""}>{target>0?duration(Math.abs(delta)):"—"}</strong><small>{target>0&&delta===0?"Durée équilibrée":target>0&&delta<0?"À ajuster":"Temps restant à planifier"}</small></div>
    <Link href={"/production/public?edition="+encodeURIComponent(data.selected)}><span>Messages du public</span><strong>{data.count??"—"}</strong><small>Consulter les messages ↗</small></Link>
   </div>
   <div className={styles.liveGrid}>
    <article className={styles.livePanel} data-live={!!live}><span className={styles.monitorLabel}><i/>{live?"À l’antenne":"État de l’antenne"}</span><h4>{live?.title??(closed?"Édition clôturée":"Aucune séquence en direct")}</h4><p>{live?live.kind+" · "+duration(live.seconds)+" prévues":"Aucun direct détecté pour cette édition"}</p></article>
    <article className={styles.nextPanel}><span className={styles.monitorLabel}>À suivre</span><h4>{next?.title??(closed?"Édition terminée":"Aucune séquence suivante")}</h4><p>{next?next.kind+" · "+slotLabel(data.start,next.offset)+" · "+duration(next.seconds):"—"}</p>{next&&<button type="button" onClick={()=>selectSequence(next.id)}>Voir la séquence →</button>}</article>
   </div>
   {rows.length>0?<div className={styles.timeline}>
    <div className={styles.timelineHeading}><div><h3>Déroulé de l’émission</h3><p>Frise proportionnelle aux durées · sélectionnez une séquence</p></div><span>{rows.length} séquences</span></div>
    <div className={styles.scale}><span>{slotLabel(data.start,0)}</span><span>{slotLabel(data.start,total)}</span></div>
    <div className={styles.overview} role="group" aria-label="Frise des durées">
     {rows.map((s,i)=><button type="button" key={s.id} data-tone={tone(s.kind)} data-live-status={s.state} aria-pressed={current?.id===s.id} style={{flexGrow:Math.max(s.seconds,1)}} title={(i+1)+". "+s.title+" · "+duration(s.seconds)} aria-label={"Séquence "+(i+1)+", "+s.kind+", "+s.title+", "+duration(s.seconds)} onClick={()=>selectSequence(s.id)}/>)}
    </div>
    <div className={styles.legend}><span><i data-tone="transition"/>Lancements</span><span><i data-tone="report"/>Reportages</span><span><i data-tone="talk"/>Plateau / débat</span><span><i data-tone="remote"/>Duplex</span><span><i data-tone="ad"/>Publicité</span><span><i data-tone="other"/>Autres</span></div>
    <div className={styles.railHeader}><span>Cartes du conducteur</span><div><button type="button" className={styles.iconButton} aria-label="Séquences précédentes" disabled={!edges.left} onClick={()=>move(-1)}>←</button><button type="button" className={styles.iconButton} aria-label="Séquences suivantes" disabled={!edges.right} onClick={()=>move(1)}>→</button></div></div>
    <div ref={rail} className={styles.rail} aria-label="Liste horizontale des séquences">
     {rows.map((s,i)=><button type="button" className={styles.card} key={s.id} data-tone={tone(s.kind)} data-live-status={s.state} data-sequence-id={s.id} aria-pressed={current?.id===s.id} title={s.title} onClick={()=>pick(s.id)}>
      <span className={styles.cardTop}><span className={styles.number}>{String(i+1).padStart(2,"0")}</span><span className={styles.kind}>{s.kind}</span><span className={styles.time}>{duration(s.seconds)}</span></span>
      <span className={styles.cardTitle}>{s.title}</span><span className={styles.cardBottom}><span>{slotLabel(data.start,s.offset)}</span><span className={styles.state}><i/>{labels[s.state]}</span></span>
     </button>)}
    </div>
    {current&&<article className={styles.detail} aria-live="polite"><div><span className={styles.eyebrow}>Séquence {rows.indexOf(current)+1} / {rows.length} · {current.kind}</span><h4>{current.title}</h4><p>{current.block?current.block+" · ":""}{current.responsible?"Responsable : "+current.responsible:""}{!current.block&&!current.responsible?"Détail du conducteur":""}</p></div><div className={styles.detailNumbers}><span>Début prévu<strong>{slotLabel(data.start,current.offset)}</strong></span><span>Durée prévue<strong>{duration(current.seconds)}</strong></span>{current.actual!==null&&<span>Durée réelle<strong>{duration(current.actual)}</strong></span>}<span>Statut<strong>{labels[current.state]}</strong></span></div></article>}
   </div>:<div className={styles.empty}>Aucune séquence dans cette édition. Ajoutez-les depuis le conducteur.</div>}
  </>:<div className={styles.empty}>Aucune émission accessible pour ce compte.</div>)}
  {!loading&&data?.alerts.map(a=><Link className={styles.warning} key={a.id} href="/production/public">Alerte info · {a.title}</Link>)}
 </section>;
}
