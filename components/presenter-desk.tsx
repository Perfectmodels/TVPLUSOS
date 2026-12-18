"use client";
import {useCallback,useEffect,useRef,useState,type PointerEvent as ReactPointerEvent} from "react";
import {notify} from "./toast-viewport";
import {createPortal} from "react-dom";
import {authenticatedRequest} from "@/lib/api-client";
import {useNewsroomRealtime} from "@/lib/use-newsroom-realtime";
import {cleanTitle} from "@/lib/rundown";
import type {SubjectType} from "@/lib/production";
import {fitPrompt,type PromptRect} from "@/lib/prompter-geometry";
import css from "./presenter-desk.module.css";

type Sequence={id:string;title:string;subject_type:SubjectType;script:string;position:number;live_state:string;block_title?:string};
type Message={id:string;name:string;recipient:string;body:string;created_at:string};
const date=(s:string)=>{const d=new Date(s);return Number.isFinite(d.getTime())?d.toLocaleString("fr-FR",{timeZone:"Africa/Libreville",day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"}):"—"};
const heading=(s:Sequence)=>cleanTitle(s.title,s.subject_type);
const bounds=(r:PromptRect)=>fitPrompt(r,window.innerWidth,window.innerHeight);
const initialRect=()=>bounds({x:window.innerWidth-540,y:window.innerHeight-440,w:520,h:410});
type Gesture={kind:"move"|"resize";x:number;y:number;rect:PromptRect;pointer:number};
export function PresenterDesk({conductorId,sequences,view="both",focusedId}:{conductorId:string;sequences:Sequence[];view?:"both"|"public"|"prompter"|"console";focusedId?:string}){
 const [sync,setSync]=useState("");
 const [messages,setMessages]=useState<Message[]>([]),[loading,setLoading]=useState(false),[error,setError]=useState(""),[query,setQuery]=useState("");
 const [open,setOpen]=useState(false),[minimized,setMinimized]=useState(false),[mounted,setMounted]=useState(false),[rect,setRect]=useState<PromptRect>({x:8,y:8,w:520,h:410}),[maximized,setMaximized]=useState(false);
 const [follow,setFollow]=useState(true),[picked,setPicked]=useState(""),[message,setMessage]=useState<Message|null>(null);
 const [font,setFont]=useState(32),[speed,setSpeed]=useState(40),[playing,setPlaying]=useState(false),[mirror,setMirror]=useState(false);
 const reader=useRef<HTMLDivElement>(null),gesture=useRef<Gesture|null>(null),previous=useRef<PromptRect|null>(null),request=useRef(0),pending=useRef(false),queued=useRef(false);
 const inbox=useRef<HTMLElement>(null),seen=useRef<Set<string>|null>(null);
 const sorted=[...sequences].sort((a,b)=>a.position-b.position);
 const active=sorted.find(s=>s.live_state==="antenne");
 const chosen=(follow&&(active||focusedId)?active??sorted.find(s=>s.id===focusedId):sorted.find(s=>s.id===picked))??sorted.find(s=>s.script?.trim())??sorted[0];
 const content=message?[(message.name||"Anonyme")+" : ",message.body].join("\n\n"):chosen?.script||"Aucun script enregistré pour cette séquence.";
 const source=message?"Message du public":chosen?heading(chosen):"Aucune séquence";
 const sourceKey=message?"message:"+message.id:"sequence:"+(chosen?.id??"");
 useEffect(()=>{setMounted(true);setRect(initialRect());const resize=()=>setRect(r=>bounds(r));window.addEventListener("resize",resize);return()=>window.removeEventListener("resize",resize)},[]);
 const load=useCallback(async function load(){if(pending.current){queued.current=true;return}pending.current=true;const token=++request.current;setLoading(true);setError("");
  try{const r=await authenticatedRequest("/api/production/conductors/"+encodeURIComponent(conductorId)+"/messages?t="+Date.now(),{timeoutMs:8000}) as {messages:Message[]};if(token===request.current){
    const previous=seen.current;
    const incoming=previous?r.messages.filter(m=>!previous.has(m.id)):[];
    seen.current=new Set(r.messages.map(m=>m.id));
    setMessages(r.messages);setSync(new Date().toLocaleTimeString("fr-FR",{timeZone:"Africa/Libreville"}));
    if(incoming.length&&view!=="prompter"){
      const count=incoming.length;
      notify({id:"audience-"+conductorId,kind:"info",title:count===1?"Nouveau message du public":count+" nouveaux messages du public",
        description:(incoming[0].name||"Anonyme")+" · "+incoming[0].body.slice(0,90),actionLabel:"Voir",action:()=>{
          setQuery("");inbox.current?.scrollIntoView({block:"center",behavior:"smooth"});
          const list=inbox.current?.querySelector("article")?.parentElement;if(list)list.scrollTop=0;
        }});
    }
  }}
  catch(e){if(token===request.current)setError(e instanceof Error?e.message:"Messages indisponibles.");}
  finally{if(token===request.current){pending.current=false;setLoading(false);if(queued.current){queued.current=false;void load()}}}
 },[conductorId,view]);
 useEffect(()=>{pending.current=false;queued.current=false;seen.current=null;setMessages([]);void load();return()=>{++request.current;pending.current=false;queued.current=false}},[load]);
 useNewsroomRealtime(()=>void load(),["production_public_messages"]);
 useEffect(()=>{const focus=()=>void load();const timer=window.setInterval(()=>{if(!document.hidden)void load()},2000);window.addEventListener("focus",focus);return()=>{window.removeEventListener("focus",focus);window.clearInterval(timer)}},[load]);
 useEffect(()=>{setPlaying(false);if(reader.current)reader.current.scrollTop=0},[sourceKey]);
 useEffect(()=>{if(!playing||!open)return;const el=reader.current;if(!el)return;let last=0,frame=0,position=el.scrollTop;
  const tick=(now:number)=>{if(last){position+=Math.min(100,now-last)*speed/1000;el.scrollTop=position;if(el.scrollTop>=el.scrollHeight-el.clientHeight-1){setPlaying(false);return;}}last=now;frame=requestAnimationFrame(tick)};
  frame=requestAnimationFrame(tick);return()=>cancelAnimationFrame(frame);
 },[playing,open,speed,sourceKey]);
 function show(){setOpen(true);setMinimized(false);setRect(r=>bounds(r))}
 function close(){setPlaying(false);setOpen(false);setMinimized(false)}
 function minimize(){setPlaying(false);setOpen(false);setMinimized(true)}
 function enlarge(){if(maximized){setRect(bounds(previous.current??initialRect()));setMaximized(false)}else{previous.current=rect;setRect(bounds({x:8,y:8,w:window.innerWidth-16,h:window.innerHeight-16}));setMaximized(true)}}
 function start(e:ReactPointerEvent<HTMLButtonElement>,kind:Gesture["kind"]){if(e.button!==0||maximized)return;e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);gesture.current={kind,x:e.clientX,y:e.clientY,rect,pointer:e.pointerId}}
 function move(e:ReactPointerEvent<HTMLButtonElement>){const g=gesture.current;if(!g||g.pointer!==e.pointerId)return;const dx=e.clientX-g.x,dy=e.clientY-g.y;setRect(bounds(g.kind==="move"?{...g.rect,x:g.rect.x+dx,y:g.rect.y+dy}:{...g.rect,w:g.rect.w+dx,h:g.rect.h+dy}))}
 function stop(){gesture.current=null}
 function choose(id:string){setPicked(id);setFollow(false);setMessage(null);show()}
 function showMessage(m:Message){setMessage(m);setFollow(false);show()}
 const filtered=messages.filter(m=>[m.name,m.recipient,m.body].join(" ").toLocaleLowerCase("fr").includes(query.toLocaleLowerCase("fr")));
 return <section className={css.desk+(view==="console"?" "+css.consoleDesk:"")} aria-label="Espace présentateur">
 <header className={css.header}><div><small>TV+ AOS / ASSISTANCE ANTENNE</small><h2>{view==="console"?"Messages et prompteur":view==="public"?"Messages des téléspectateurs":view==="prompter"?"Prompteur":"Scripts et messages du public"}</h2><p>{view==="console"?"Déplaçable et redimensionnable":view==="public"?"Consultez les réactions et choisissez les messages à lire à l’antenne.":"Lisez les textes enregistrés sans quitter cette édition."}</p></div>{view!=="public"&&<button className={css.primary} onClick={()=>{if(!open&&!minimized){setMessage(null);if(view==="console"&&focusedId&&active&&active.id!==focusedId){setPicked(focusedId);setFollow(false)}else setFollow(true)}show()}}>{open?"Afficher le prompteur":"Ouvrir le prompteur ↗"}</button>}</header>
 <div className={view==="both"?css.grid:"space-y-3"}>{view!=="public"&&view!=="console"&&<section className={css.panel}><div className={css.panelHead}><h3>Scripts présentateur</h3><span>{sorted.filter(s=>s.script.trim()).length} / {sorted.length}</span></div>
 {active&&<p className={css.live}>● À l’antenne · {heading(active)}</p>}
 <div className={css.scriptList}>{sorted.length?sorted.map(s=><button className={css.scriptRow} key={s.id} onClick={()=>choose(s.id)}><span><small>{s.block_title||"Séquence"}{s.live_state==="antenne"?" · EN DIRECT":""}</small><b>{heading(s)}</b></span><span>{s.script.trim()?"Lire ↗":"Non rédigé"}</span></button>):<p>Aucune séquence dans ce conducteur.</p>}</div>
 </section>}{view!=="prompter"&&<section ref={inbox} className={css.panel}><div className={css.panelHead}><h3>Messages du public</h3><span>{messages.length} · {sync?"Relevé à "+sync:"Actualisation…"}</span><button onClick={()=>void load()} disabled={loading}>{loading?"Chargement…":"Actualiser"}</button></div>
 <input className={css.search} aria-label="Rechercher dans les messages" placeholder="Rechercher un nom ou un message" value={query} onChange={e=>setQuery(e.target.value)}/>
 {error&&<p role="alert" className={css.error}>{error}</p>}
 {!loading&&!error&&!filtered.length&&<p className={css.empty}>{messages.length?"Aucun résultat.":"Aucun message associé à cette édition."}</p>}
 <div className={css.messageList}>{filtered.map(m=><article key={m.id} className={css.message}><div><b>{m.name||"Anonyme"}</b><small>{date(m.created_at)}</small></div>{m.recipient&&<small>Destinataire : {m.recipient}</small>}<p>{m.body}</p><button onClick={()=>showMessage(m)}>Lire au prompteur ↗</button></article>)}</div>
 </section>}</div>
 {mounted&&minimized&&createPortal(<div className={css.dock}><button onClick={show}>↗ Restaurer le prompteur</button><button aria-label="Fermer le prompteur réduit" onClick={close}>×</button></div>,document.body)}
 {mounted&&open&&createPortal(<section className={css.floating} role="region" aria-label="Mini-prompteur flottant" style={{left:rect.x,top:rect.y,width:rect.w,height:rect.h}}>
 <header className={css.floatHead}><button className={css.grip} title="Déplacer le prompteur" aria-label="Déplacer le prompteur avec les flèches du clavier" onPointerDown={e=>start(e,"move")} onPointerMove={move} onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop} onKeyDown={e=>{const delta:Record<string,[number,number]>={ArrowLeft:[-20,0],ArrowRight:[20,0],ArrowUp:[0,-20],ArrowDown:[0,20]};const d=delta[e.key];if(d&&!maximized){e.preventDefault();setRect(r=>bounds({...r,x:r.x+d[0],y:r.y+d[1]}))}}}>⠿</button><div><small>TV+ AOS · PROMPTEUR</small><b>{source}</b></div><button aria-label={maximized?"Restaurer la taille":"Agrandir"} onClick={enlarge}>{maximized?"↙":"⛶"}</button><button aria-label="Réduire le prompteur" onClick={minimize}>—</button><button aria-label="Fermer le prompteur" onClick={close}>×</button></header>
 <div className={css.floatControls}><label><input type="checkbox" checked={follow&&!message} onChange={e=>{setMessage(null);setFollow(e.target.checked)}}/> Suivre le direct</label><select aria-label="Script à afficher" value={message?"message":chosen?.id??""} onChange={e=>{setMessage(null);setPicked(e.target.value);setFollow(false)}}>{message&&<option value="message">Message du public</option>}{!sorted.length&&<option value="">Aucun script</option>}{sorted.map(s=><option key={s.id} value={s.id}>{heading(s)}</option>)}</select></div>
 <div ref={reader} className={css.reader} tabIndex={0} onWheel={()=>setPlaying(false)} onTouchStart={()=>setPlaying(false)}><div style={{fontSize:font,transform:mirror?"scaleX(-1)":undefined}}>{content}</div></div>
 <footer className={css.floatFooter}><button className={css.play} onClick={()=>setPlaying(v=>!v)}>{playing?"Pause":"Lecture"}</button><button aria-label="Revenir au début du script" onClick={()=>{setPlaying(false);if(reader.current)reader.current.scrollTop=0}}>↺</button><label>Vitesse <input aria-label="Vitesse du défilement" type="range" min={10} max={140} value={speed} onChange={e=>setSpeed(Number(e.target.value))}/></label><button aria-label="Diminuer la taille du texte" disabled={font<=18} onClick={()=>setFont(v=>Math.max(18,v-4))}>A−</button><button aria-label="Augmenter la taille du texte" disabled={font>=84} onClick={()=>setFont(v=>Math.min(84,v+4))}>A+</button><button aria-pressed={mirror} onClick={()=>setMirror(v=>!v)}>Miroir</button></footer>
 {!maximized&&<button className={css.resize} aria-label="Redimensionner le prompteur" title="Redimensionner" onPointerDown={e=>start(e,"resize")} onPointerMove={move} onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop} onKeyDown={e=>{const delta:Record<string,[number,number]>={ArrowLeft:[-20,0],ArrowRight:[20,0],ArrowUp:[0,-20],ArrowDown:[0,20]};const d=delta[e.key];if(d){e.preventDefault();setRect(r=>bounds({...r,w:r.w+d[0],h:r.h+d[1]}))}}}>◢</button>}
 </section>,document.body)}
 </section>
}
