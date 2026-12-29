"use client";
import {useDashboardViewPermissions} from "@/components/dashboard-role-context";

import {confirmAction} from "@/components/action-confirmation";
import {LocalReturn} from "./local-return";
import Link from "next/link";
import {useCallback,useEffect,useRef,useState} from "react";
import {authenticatedRequest} from "@/lib/api-client";
import {useNewsroomRealtime} from "@/lib/use-newsroom-realtime";
import {canControlLive,canAccessProductionModule,type SubjectType} from "@/lib/production";
import {cleanTitle,readKind,at} from "@/lib/rundown";
import {plannedSeconds} from "@/lib/show-catalog";

import css from "./antenna-studio.module.css";
import {LiveAlerts} from "./live-alerts";
import {PresenterDesk} from "./presenter-desk";
import {RestartEditionButton} from "./restart-edition-button";
import {useAntennaFollow} from "@/lib/use-antenna-follow";
type Edition={workflow_state?:string;planned_start?:string;planned_duration_seconds?:number;id:string;name:string;air_date:string};
type Sequence={hidden_at?:string|null;id:string;title:string;subject_type:SubjectType;block_title?:string;position:number;duration_seconds:number;live_state:"en_attente"|"pret"|"antenne"|"termine"|"saute";actual_started_at:string|null;actual_duration_seconds:number|null;presenter_ready:boolean;workflow_state:string;script:string;studio_notes:string;camera_source:string;jri_name:string|null;guest_names:string[]};
type Detail={conductor:Edition;subjects:Sequence[];serverNow?:number};
const format=(s:number)=>[Math.floor(Math.abs(s)/3600),Math.floor(Math.abs(s)/60)%60,Math.floor(Math.abs(s))%60].map(n=>String(n).padStart(2,"0")).join(":");
const label={en_attente:"Prêt",pret:"Prêt",antenne:"En direct",termine:"Diffusé",saute:"Sauté"};
export function LiveControlRoom({presenter=false}:{presenter?:boolean}={}){
 const {appRole,roles}=useDashboardViewPermissions();
 const control=!presenter&&canControlLive(appRole,roles);
 const [preview,setPreview]=useState(""),[size,setSize]=useState(21);
 const [follow,setFollow]=useState(true);
 const {editions:onAir,stale:followStale}=useAntennaFollow();
 const [editions,setEditions]=useState<Edition[]>([]),[id,setId]=useState(""),[detail,setDetail]=useState<Detail|null>(null),[clock,setClock]=useState(Date.now()),[offset,setOffset]=useState(0),[error,setError]=useState(""),[busy,setBusy]=useState(false),[stale,setStale]=useState(false);
 const staleRef=useRef(false),rail=useRef<HTMLDivElement>(null),requestId=useRef(0),running=useRef(false),root=useRef<HTMLDivElement>(null);
 useEffect(()=>{let active=true;void authenticatedRequest("/api/production/conductors").then(v=>{if(!active)return;const rows=(v as {conductors:Edition[]}).conductors;setEditions(rows);const requested=new URLSearchParams(window.location.search).get("edition");if(requested)setFollow(false);setId(requested||rows[0]?.id||"")}).catch(e=>{if(active)setError(e.message)});return()=>{active=false}},[]);
 useEffect(()=>{if(follow&&!followStale&&onAir[0]?.id&&!running.current)setId(onAir[0].id)},[follow,onAir,followStale]);
 const load=useCallback(async()=>{if(!id)return;const version=++requestId.current;const start=Date.now();try{const result=await authenticatedRequest("/api/production/conductors/"+encodeURIComponent(id)) as Detail;if(version!==requestId.current)return;setDetail(result);if(staleRef.current){setError("");staleRef.current=false;}if(typeof result.serverNow==="number")setOffset(result.serverNow-(start+Date.now())/2);setStale(false);}catch(e){if(version!==requestId.current)return;staleRef.current=true;setStale(true);setError(e instanceof Error?e.message:"Synchronisation indisponible.");}},[id]);
 useEffect(()=>{setDetail(null);setPreview("");setError("");void load();const timer=setInterval(()=>{if(!document.hidden&&!running.current)void load()},5000);const focus=()=>void load();window.addEventListener("focus",focus);return()=>{++requestId.current;clearInterval(timer);window.removeEventListener("focus",focus)}},[load]);
 useNewsroomRealtime(()=>{if(!running.current)void load()},["production_subjects","production_conductors","production_live_events"]);
 useEffect(()=>{const timer=setInterval(()=>setClock(Date.now()),250);return()=>clearInterval(timer)},[]);
 const currentDetail=detail?.conductor.id===id?detail:null;
 const rows=currentDetail?currentDetail.subjects.filter(r=>!r.hidden_at).sort((a,b)=>a.position-b.position):[];
 const current=rows.find(r=>r.live_state==="antenne");
 const next=rows.find(r=>(r.live_state==="pret"||r.live_state==="en_attente")&&(!current||r.position>current.position));
 const scriptRow=rows.find(s=>s.id===preview)??current??next;
 useEffect(()=>{
   setPreview("");
   const list=rail.current,el=list?.querySelector<HTMLElement>('[aria-current="step"]');
   if(list&&el)list.scrollTop+=el.getBoundingClientRect().top-list.getBoundingClientRect().top-6;
   else if(list)list.scrollTop=0;
 },[current?.id,id]);
 const elapsed=current?.actual_started_at?Math.max(0,Math.floor((clock+offset-Date.parse(current.actual_started_at))/1000)):0;
 const remaining=current?current.duration_seconds-elapsed:0;
 const total=rows.reduce((n,r)=>n+r.duration_seconds,0),done=rows.filter(r=>r.live_state==="termine"||r.live_state==="saute").length;
 const real=rows.reduce((n,r)=>n+(r.actual_duration_seconds??0),0)+elapsed;
 const disabled=busy||stale||!control||currentDetail?.conductor.workflow_state==="clos"||currentDetail?.conductor.workflow_state==="archive";
 async function action(path:string,payload:object){if(running.current||disabled)return;running.current=true;setBusy(true);setError("");++requestId.current;try{await authenticatedRequest(path,{method:"POST",body:JSON.stringify(payload)});await load()}catch(e){setError(e instanceof Error?e.message:"Action non confirmée.");await load()}finally{running.current=false;setBusy(false)}}
 function single(s:Sequence,actionName:string){void action("/api/production/live",{conductorId:id,subjectId:s.id,action:actionName})}
 function take(){if(!next)return;if(!current){void action("/api/production/conductors/"+encodeURIComponent(id)+"/start",{});return;}void action("/api/production/live/take",{conductorId:id,currentId:current?.id??null,nextId:next.id})}
 const title=id&&!currentDetail?"Ouverture du conducteur…":current?cleanTitle(current.title,current.subject_type):next?cleanTitle(next.title,next.subject_type):rows.length?"Conducteur terminé":"Aucune séquence programmée";
 const airStart=currentDetail?.conductor.planned_start?.slice(0,5)||currentDetail?.conductor.name.split(" · ")[1]?.match(/^\d\d:\d\d/)?.[0]||"";
 const lead=current??next;
 const following=current?next:rows.find(r=>next&&r.position>next.position&&["pret","en_attente"].includes(r.live_state));
 let position=0;
 return <div ref={root} className={css.room}>
 <div className={css.strip}><header className={css.roomHeader}><div className={css.brand}><div><h1>{currentDetail?.conductor.name.split(" · ")[0]||(presenter?"Présentation":"Régie")}</h1>{current&&<b className={css.onAir}>● EN DIRECT</b>}</div></div><div className={css.roomActions}><span className={stale?css.offline:css.online}>{stale?"Synchronisation interrompue":"Connecté"}</span><span className={css.wallClock}>{new Date(clock+offset).toLocaleTimeString("fr-FR",{timeZone:"Africa/Libreville"})}</span><button onClick={()=>{if(document.fullscreenElement)void document.exitFullscreen().catch(()=>{});else void document.documentElement.requestFullscreen?.().catch(()=>{})}}>Plein écran</button></div></header>
 <div className={css.roomSelect}><select aria-label="Édition en régie" value={id} disabled={busy} onChange={e=>{setFollow(false);setId(e.target.value)}}>{id&&!editions.some(e=>e.id===id)&&<option value={id}>Édition sélectionnée</option>}{editions.map(e=><option key={e.id} value={e.id}>{e.air_date} · {e.name}</option>)}</select><button onClick={()=>void load()}>Actualiser</button><label className="flex items-center gap-2"><input type="checkbox" checked={follow} onChange={e=>setFollow(e.target.checked)}/> Suivi auto</label>{id&&<Link href={canAccessProductionModule(appRole,roles,"writing")?"/production/conducteurs/"+id:"/production/presentateur/preparation?edition="+id}>{presenter?"Préparer les textes":"Modifier"}</Link>}</div></div>
 {error&&<p className={css.error} role="alert">{error}</p>}

 <div className={css.airGrid}>
  <section className={css.lineup} aria-label="Conducteur antenne">
   <div className={css.lineHead}><h2>Conducteur</h2><span>{done} / {rows.length} séquences</span></div>
   <div className={css.lineLabels}><span>N°</span><span>Séquence</span><span>Durée</span><span className={css.airTime}>Heure</span></div>
   <div className={css.lineScroll} role="region" ref={rail} tabIndex={0} aria-label="Liste des séquences">
    {!rows.length&&<p className={css.muted}>{id&&!currentDetail&&!error?"Chargement…":"Aucune séquence disponible"}</p>}
    {rows.map((r,i)=>{
      const start=position;position+=r.duration_seconds;
      const active=r.id===current?.id;
      const state=active?"En direct":r.id===following?.id?"À suivre":!current&&r.id===next?.id?"Au départ":label[r.live_state];
      return <details key={r.id} className={css.lineItem} aria-current={active?"step":undefined} data-next={r.id===following?.id}>
       <summary><span>{String(i+1).padStart(2,"0")}</span>
        <span><b>{cleanTitle(r.title,r.subject_type)}</b><small>{state} · {readKind(r.title,r.subject_type)}</small></span>
        <time dateTime={"PT"+r.duration_seconds+"S"}>{format(r.duration_seconds)}</time><time className={css.airTime}>{airStart?at(airStart,start):"+"+format(start)}</time>
       </summary>
       <div><small>{airStart?at(airStart,start)+" – "+at(airStart,position):"Début à +"+format(start)} · {r.block_title||"Déroulé"}</small>
        <p>{[r.jri_name,r.camera_source,...(r.guest_names??[])].filter(Boolean).join(" · ")}</p>
        {r.script&&<p>{r.script}</p>}{r.studio_notes&&<p>{r.studio_notes}</p>}
       </div>
      </details>
    })}
   </div>
   <details className={css.lineTotal}><summary>Total prévu <b>{format(total)}</b></summary>
    <p>Durée réelle · {format(real)}</p><p>Créneau · {format(currentDetail?.conductor.planned_duration_seconds??plannedSeconds(currentDetail?.conductor.name??"")??total)}</p>
   </details>
  </section>
  <div className={css.controlGrid}>
   <section className={css.monitor}><LocalReturn/><div className={css.program}>
    <div className={css.monitorTop}><span className={current?css.onAir:css.standby}>{current?"À L’ANTENNE":next?"EN ATTENTE DU TOP":"HORS ANTENNE"}</span><small>{control?"Régie":"Consultation"}</small></div>
    <h2>{title}</h2>
    {following&&<div className={css.upNext}><span><small>À suivre</small><b>{cleanTitle(following.title,following.subject_type)}</b></span><time>{format(following.duration_seconds)}</time></div>}
    </div><div className={css.timing}>{lead&&<><div className={current&&remaining<=0?css.overtime:current&&remaining<=10?css.finalSeconds:css.countdown}>{current?(remaining<0?"+":"")+format(remaining):next?format(next.duration_seconds):"00:00:00"}</div><p className={css.timerLabel}>{current?(remaining<0?"DÉPASSEMENT":"TEMPS RESTANT"):"DURÉE PRÉVUE"}</p>
 <div className={css.progress}><i style={{width:(current?Math.min(100,elapsed/Math.max(1,current.duration_seconds)*100):0)+"%"}}/></div><div className={css.monitorBottom}><span>Écoulé {format(elapsed)}</span><span>Prévu {format(current?.duration_seconds??next?.duration_seconds??0)}</span></div>
 </>}
    <div className={css.liveButtons}>{control&&<><button className={css.take} disabled={disabled||!next} onClick={take}>{current?"Séquence suivante":"Lancer l’émission"}</button>{(!!current||done>0||currentDetail?.conductor.workflow_state==="clos"||currentDetail?.conductor.workflow_state==="transfere_antenne")&&<details className={css.resetTools}><summary>Relance / arrêt</summary>{(current||done>0||currentDetail?.conductor.workflow_state==="transfere_antenne"||currentDetail?.conductor.workflow_state==="clos")&&id&&currentDetail?.conductor.workflow_state!=="archive"&&(currentDetail?.conductor.workflow_state!=="clos"||appRole==="admin"||roles.some(r=>["directeur_information","redacteur_en_chef","chef_edition"].includes(r)))&&<RestartEditionButton id={id} disabled={busy||stale} onRestart={load}/>}</details>}{current&&<button className={css.stop} disabled={disabled} onClick={async()=>{if(await confirmAction("Terminer la séquence en cours ?"))single(current,"terminer")}}>Terminer</button>}</>}</div>

   </div></section>
   <section className={css.preview}>
    {current?.studio_notes&&<p className={css.instructions}>{current.studio_notes}</p>}
    <p className={css.kicker}>Texte présentateur</p><div className={css.airLine}><select value={preview} onChange={e=>setPreview(e.target.value)} aria-label="Texte à prévisualiser"><option value="">Suivre le direct</option>{rows.map((s,i)=><option key={s.id} value={s.id}>{i+1} · {cleanTitle(s.title,s.subject_type)}</option>)}</select><button onClick={()=>setSize(n=>Math.max(14,n-2))}>A−</button><button onClick={()=>setSize(n=>Math.min(52,n+2))}>A+</button></div><p className={css.notes} style={{fontSize:size}}>{scriptRow?.script||"Aucun texte enregistré."}</p>
   </section>
  </div>
 <div className={css.airAside}><h2>Réactions du public</h2>
 {currentDetail&&<LiveAlerts key={"alerts-"+id} id={id} active={!!current} closed={["clos","archive"].includes(currentDetail.conductor.workflow_state??"")} control={control} review={canAccessProductionModule(appRole,roles,"overview")}/>}
 {currentDetail&&<PresenterDesk key={id} conductorId={id} sequences={rows} view="console" focusedId={scriptRow?.id}/>}
 </div></div>
 </div>
}