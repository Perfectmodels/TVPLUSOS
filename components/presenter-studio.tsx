"use client";
import {useDashboardViewPermissions} from "@/components/dashboard-role-context";
import Link from "next/link";
import {useCallback,useEffect,useMemo,useRef,useState} from "react";
import {authenticatedRequest} from "@/lib/api-client";
import {useNewsroomRealtime} from "@/lib/use-newsroom-realtime";
import {workDay} from "@/lib/newsroom";
import {cleanTitle,readKind,sequenceFields} from "@/lib/rundown";
import {canAccessProductionModule,type SubjectType} from "@/lib/production";
import {hasBusinessRole} from "@/lib/types";
import {PresenterDesk} from "./presenter-desk";
import {useAntennaFollow} from "@/lib/use-antenna-follow";
import css from "./presenter-studio.module.css";
type Edition={id:string;name:string;air_date:string;workflow_state:string;planned_start?:string|null;presenter_name?:string};
type Sequence={hidden_at?:string|null;id:string;title:string;subject_type:SubjectType;position:number;duration_seconds:number;live_state:string;actual_started_at:string|null;script:string;studio_notes:string;block_title?:string};
type Detail={conductor:Edition;subjects:Sequence[];serverNow?:number};
const fmt=(seconds:number)=>{const n=Math.max(0,Math.floor(Math.abs(seconds)));return [Math.floor(n/3600),Math.floor(n/60)%60,n%60].map(x=>String(x).padStart(2,"0")).join(":")};
const dateLabel=(d:string)=>new Date(d+"T12:00:00+01:00").toLocaleDateString("fr-FR",{dateStyle:"medium",timeZone:"Africa/Libreville"});
const title=(s:Sequence)=>cleanTitle(s.title,s.subject_type);
const isClosed=(e:Edition)=>["clos","archive"].includes(e.workflow_state);
export function PresenterStudio(){
 const {appRole,roles,denied}=useDashboardViewPermissions();
 const canWrite=appRole==="admin"||["directeur_information","redacteur_en_chef","chef_edition","presentateur"].some(r=>hasBusinessRole(roles,r as "directeur_information"|"redacteur_en_chef"|"chef_edition"|"presentateur"));
 const canOpenConductor=canAccessProductionModule(appRole,roles,"writing",denied);
 const [follow,setFollow]=useState(true);
 const {editions:onAir,stale:followStale}=useAntennaFollow();
 const [editions,setEditions]=useState<Edition[]>([]),[id,setId]=useState(""),[detail,setDetail]=useState<Detail|null>(null),[listBusy,setListBusy]=useState(true),[listError,setListError]=useState("");
 const [clock,setClock]=useState(()=>Date.now()),[offset,setOffset]=useState(0),[lastSync,setLastSync]=useState(0),[error,setError]=useState(""),[busy,setBusy]=useState(false),[focusMode,setFocusMode]=useState(false),[size,setSize]=useState(32),[previewId,setPreviewId]=useState("");
 const request=useRef<{id:string;controller:AbortController}|null>(null),listRequest=useRef<AbortController|null>(null),reader=useRef<HTMLDivElement>(null);
 const loadList=useCallback(async()=>{listRequest.current?.abort();const controller=new AbortController();listRequest.current=controller;setListBusy(true);setListError("");try{const r=await authenticatedRequest("/api/production/conductors",{signal:controller.signal,feedback:false}) as {conductors:Edition[]};if(controller.signal.aborted)return;if(!Array.isArray(r.conductors))throw Error("Liste des émissions invalide.");setEditions(r.conductors);setId(old=>{if(old&&r.conductors.some(e=>e.id===old))return old;const wanted=new URLSearchParams(window.location.search).get("edition");return r.conductors.find(e=>e.id===wanted)?.id??r.conductors.find(e=>e.air_date===workDay()&&!isClosed(e))?.id??r.conductors.find(e=>!isClosed(e))?.id??r.conductors[0]?.id??""});}catch(e){if(!controller.signal.aborted)setListError(e instanceof Error?e.message:"Émissions indisponibles.");}finally{if(!controller.signal.aborted)setListBusy(false)}},[]);
 useEffect(()=>{if(new URLSearchParams(window.location.search).get("edition"))setFollow(false);void loadList();return()=>listRequest.current?.abort()},[loadList]);
 useEffect(()=>{if(follow&&!followStale&&onAir[0]?.id)setId(onAir[0].id)},[follow,onAir,followStale]);
 const refresh=useCallback(async()=>{if(!id||request.current?.id===id)return;request.current?.controller.abort();const controller=new AbortController(),job={id,controller};request.current=job;setBusy(true);const started=Date.now();try{const r=await authenticatedRequest("/api/production/conductors/"+encodeURIComponent(id),{signal:controller.signal,feedback:false,timeoutMs:15000}) as Detail;if(controller.signal.aborted||request.current!==job)return;if(r.conductor?.id!==id||!Array.isArray(r.subjects))throw Error("Conducteur invalide.");const received=Date.now();setDetail(r);setOffset(typeof r.serverNow==="number"?r.serverNow-(started+received)/2:0);setLastSync(received);setError("");}catch(e){if(!controller.signal.aborted&&request.current===job)setError(e instanceof Error?e.message:"Synchronisation indisponible.");}finally{if(request.current===job){request.current=null;setBusy(false)}}},[id]);
 useEffect(()=>{setDetail(null);setPreviewId("");setLastSync(0);setError("");if(!id)return;void refresh();const interval=window.setInterval(()=>{if(!document.hidden)void refresh()},8000);const focus=()=>void refresh();window.addEventListener("focus",focus);document.addEventListener("visibilitychange",focus);return()=>{request.current?.controller.abort();request.current=null;clearInterval(interval);window.removeEventListener("focus",focus);document.removeEventListener("visibilitychange",focus)}},[id,refresh]);
 useNewsroomRealtime(()=>void refresh(),["production_subjects","production_conductors","production_live_events"]);
 useEffect(()=>{const timer=window.setInterval(()=>setClock(Date.now()),250);return()=>clearInterval(timer)},[]);
 useEffect(()=>{const onChange=()=>{if(!document.fullscreenElement)setFocusMode(false)};const onKey=(e:KeyboardEvent)=>{if(e.key==="Escape")setFocusMode(false)};document.addEventListener("fullscreenchange",onChange);window.addEventListener("keydown",onKey);return()=>{document.removeEventListener("fullscreenchange",onChange);window.removeEventListener("keydown",onKey)}},[]);
 const edition=detail?.conductor.id===id?detail.conductor:null;
 const rows=useMemo(()=>detail?.conductor.id===id?detail.subjects.filter(r=>!r.hidden_at).sort((a,b)=>a.position-b.position):[],[detail,id]);
 const closed=!!edition&&isClosed(edition);
 const active=closed?undefined:rows.find(s=>s.live_state==="antenne");
 const next=closed?undefined:rows.find(s=>["pret","en_attente"].includes(s.live_state)&&(!active||s.position>active.position));
 const preview=rows.find(s=>s.id===previewId)??next??rows.find(s=>s.script.trim())??rows[0];
 const displayed=active??preview;
 const started=active?.actual_started_at?Date.parse(active.actual_started_at):NaN;
 const elapsed=Number.isFinite(started)?Math.max(0,Math.floor((clock+offset-started)/1000)):null;
 const remaining=active&&elapsed!==null?active.duration_seconds-elapsed:null;
 const stale=!!error||!!lastSync&&clock-lastSync>20000;
 const done=rows.filter(s=>["termine","saute"].includes(s.live_state)).length;
 const progress=active&&elapsed!==null?Math.min(100,elapsed/Math.max(1,active.duration_seconds)*100):0;
 const noScript=displayed&&!sequenceFields(readKind(displayed.title,displayed.subject_type)).scriptLabel;
 useEffect(()=>{if(reader.current)reader.current.scrollTop=0},[displayed?.id]);
 async function fullscreen(){if(focusMode){setFocusMode(false);if(document.fullscreenElement)await document.exitFullscreen().catch(()=>{});return}setFocusMode(true);if(document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen().catch(()=>{});}
 function chooseEdition(value:string){setFollow(false);setId(value);setPreviewId("");const url=new URL(window.location.href);url.searchParams.set("edition",value);window.history.replaceState(null,"",url);}
 return <div className={css.studio+(focusMode?" "+css.focus:"")}>
 <header className={css.header}><div><small>TV+ Afrique · Antenne</small><h1>Studio présentateur</h1><p>Lecture et suivi du direct · commandes de diffusion en régie</p></div><div className={css.headerActions}><span className={css.wallClock}>{new Date(clock+offset).toLocaleTimeString("fr-FR",{timeZone:"Africa/Libreville"})}</span><button type="button" onClick={()=>void fullscreen()}>{focusMode?"Quitter le plein écran":"Plein écran"}</button></div></header>
 <div className={css.toolbar}><label>Émission<select aria-label="Choisir une émission" value={id} disabled={listBusy||!editions.length} onChange={e=>chooseEdition(e.target.value)}>{!editions.length&&<option value="">{listBusy?"Chargement…":"Aucune émission"}</option>}{id&&!editions.some(e=>e.id===id)&&<option value={id}>Émission en direct</option>}{editions.map(e=><option key={e.id} value={e.id}>{dateLabel(e.air_date)} · {e.name}</option>)}</select></label><div className={css.toolbarActions}><label className="flex items-center gap-2"><input type="checkbox" checked={follow} onChange={e=>setFollow(e.target.checked)}/> Suivre le direct</label><button type="button" disabled={busy||listBusy} onClick={()=>id?void refresh():void loadList()}>Resynchroniser</button>{id&&canWrite&&<Link href={(canOpenConductor?"/production/conducteurs/"+encodeURIComponent(id):"/production/presentateur/preparation?edition="+encodeURIComponent(id))}>Préparer les textes ↗</Link>}</div></div>
 {listError&&<p role="alert" className={css.warning}>{listError}</p>}
 {stale&&<p role="alert" className={css.warning}>Synchronisation interrompue. Dernières données reçues : le statut et le chronomètre ne sont pas garantis. {error}</p>}
 {edition?<><div className={css.edition}><div><h2>{edition.name.split(" · ")[0]}</h2><p>{dateLabel(edition.air_date)}{edition.planned_start?" · "+edition.planned_start.slice(0,5):""}{edition.presenter_name?" · "+edition.presenter_name:""}</p></div><div className={css.sync} data-stale={stale}>{stale?"Données non actualisées":lastSync?"Synchronisé à "+new Date(lastSync).toLocaleTimeString("fr-FR",{timeZone:"Africa/Libreville"}):"Synchronisation…"}</div></div>
 <div className={css.grid}>
 <main className={css.main}>
 <section className={css.monitor} aria-label="Chronomètre de la séquence"><div className={css.monitorHead}><span className={css.signal} data-live={!!active&&!stale}>{stale?"État à confirmer":closed?"Émission clôturée":active?"En direct":"En attente de la régie"}</span><span>{done} / {rows.length} séquences traitées</span></div><h2>{active?title(active):closed?"Fin de l’émission":next?title(next):"Aucune séquence à venir"}</h2><p>{active?readKind(active.title,active.subject_type):closed?"Consultation des textes enregistrés":next?"Prochaine séquence programmée":""}</p><div className={css.timer} data-tone={stale?"stale":remaining!==null&&remaining<0?"over":remaining!==null&&remaining<=10?"warning":"normal"}>{stale?"— : — : —":active?(remaining===null?"— : — : —":(remaining<0?"+":"")+fmt(remaining)):next?fmt(next.duration_seconds):"— : — : —"}</div><p className={css.timerLabel}>{active?remaining===null?"Heure de départ indisponible":remaining<0?"Dépassement":"Temps restant":closed?"Émission terminée":"Durée prévue"}</p><progress max={100} value={stale?0:progress} aria-label="Progression de la séquence"/></section>
 <section className={css.reading}><header><div><small>{active?"Texte de la séquence en cours":closed?"Texte enregistré · consultation":"Aperçu avant antenne"}</small><h2>{displayed?title(displayed):"Texte à lire"}</h2></div><div className={css.textSize}><button type="button" disabled={size<=22} aria-label="Réduire le texte" onClick={()=>setSize(s=>Math.max(22,s-4))}>A−</button><button type="button" disabled={size>=64} aria-label="Agrandir le texte" onClick={()=>setSize(s=>Math.min(64,s+4))}>A+</button></div></header>
 {!active&&rows.length>0&&<label className={css.previewSelect}>Choisir un texte à consulter<select value={displayed?.id??""} onChange={e=>setPreviewId(e.target.value)}>{rows.map(s=><option key={s.id} value={s.id}>{title(s)}</option>)}</select></label>}
 <div ref={reader} className={css.reader} tabIndex={0} style={{fontSize:size}}>{displayed?.script?.trim()?displayed.script:noScript?"Cette séquence ne nécessite pas de texte présentateur.":"Aucun texte enregistré pour cette séquence."}</div>
 {active?.studio_notes&&<details className={css.notes}><summary>Consignes de régie</summary><p>{active.studio_notes}</p></details>}
 </section>
 </main>
 <aside className={css.side}><section className={css.next}><small>À suivre</small><h2>{next?title(next):closed?"Émission terminée":"Aucune séquence suivante"}</h2>{next&&<><strong>{fmt(next.duration_seconds)}</strong><p>{readKind(next.title,next.subject_type)}</p></>}</section>
 <PresenterDesk key={id} conductorId={id} sequences={rows} view="console" focusedId={displayed?.id}/>
 </aside>
 </div>
 <section className={css.rundown}><header><h2>Déroulé antenne</h2><span>{done} / {rows.length}</span></header><div className={css.rail}>{rows.map((s,i)=><div key={s.id} className={css.sequence} data-live={s.id===active?.id} data-done={["termine","saute"].includes(s.live_state)} aria-current={s.id===active?.id?"step":undefined}><small>{String(i+1).padStart(2,"0")} · {fmt(s.duration_seconds)}</small><b>{title(s)}</b><span>{s.id===active?.id?"À l’antenne":s.live_state==="termine"?"Diffusée":s.live_state==="saute"?"Sautée":"À venir"}</span></div>)}</div></section>
 </>:<p role="status" className={css.empty}>{listBusy||busy?"Chargement de l’émission…":id?"Le conducteur est indisponible. Resynchronisez pour réessayer.":"Aucune émission accessible."}</p>}
 </div>;
}
