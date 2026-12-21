"use client";
import Link from "next/link";
import {useTeamStore} from "@/lib/store";
import { useEffect,useState,useCallback,useRef } from "react";
import { authenticatedRequest } from "@/lib/api-client";
import { PageHeader } from "@/components/page-header";
import { EditionQR } from "@/components/edition-qr";
import { canAccessProductionModule } from "@/lib/production";
import { useNewsroomRealtime } from "@/lib/use-newsroom-realtime";
import {EditionPolls} from "@/components/edition-polls";
import {GUEST_STAGES} from "@/lib/production";
type Guest={id:string;name:string;stage:string;conductor_id:string};
type Poll={id:string;question:string;status:string;result:{total:number;candidates:{name:string;votes:number}[]}|null};
type Data={scoped?:boolean;selected?:string;editions:{id:string;name:string;air_date:string}[];alerts:{id:string;title:string;detail:string;severity:string}[];messages:{id:string;name:string;recipient:string;body:string;created_at:string}[];messagesUnavailable:boolean;messageCount:number|null};
export default function AudiencePage(){
 const appRole=useTeamStore(s=>s.appRole),roles=useTeamStore(s=>s.roleMetiers),denied=useTeamStore(s=>s.deniedModules);
 const admin=appRole==="admin",canManage=canAccessProductionModule(appRole,roles,"writing",denied);
 const [data,setData]=useState<Data|null>(null),[edition,setEdition]=useState(""),[error,setError]=useState(""),[search,setSearch]=useState(""),[saved,setSaved]=useState<string[]>([]),[lastUpdated,setLastUpdated]=useState("");
 const [guests,setGuests]=useState<Guest[]|null>(null),[polls,setPolls]=useState<Poll[]|null>(null);
 const current=edition||data?.selected||"";
 const date=data?.editions.find(e=>e.id===current)?.air_date;
 const guestsAllowed=canAccessProductionModule(appRole,roles,"guests",denied);
 useEffect(()=>{
  setGuests(null);setPolls(null);if(!current||!date)return;
  const controller=new AbortController(),signal=controller.signal;
  const refresh=()=>{
   if(guestsAllowed)void authenticatedRequest("/api/production/guests?date="+encodeURIComponent(date),{signal,timeoutMs:9000}).then(r=>{if(!signal.aborted)setGuests((r as {guests:Guest[]}).guests.filter(g=>g.conductor_id===current))}).catch(()=>{if(!signal.aborted)setGuests(null)});
   if(canManage)void authenticatedRequest("/api/production/conductors/"+encodeURIComponent(current)+"/polls",{signal,timeoutMs:9000}).then(r=>{if(!signal.aborted)setPolls((r as {polls:Poll[]}).polls)}).catch(()=>{if(!signal.aborted)setPolls(null)});
  };
  refresh();const timer=setInterval(()=>{if(!document.hidden)refresh()},15000);
  return()=>{controller.abort();clearInterval(timer)}
 },[current,date,guestsAllowed,canManage]);
 const generation=useRef(0),pending=useRef(false),queued=useRef(false);
 const load=useCallback(async function load(){
  if(pending.current){queued.current=true;return}
  pending.current=true;const token=++generation.current;
  try{const d=await authenticatedRequest("/api/production/public?edition="+encodeURIComponent(edition)+"&t="+Date.now(),{timeoutMs:8000}) as Data;if(token!==generation.current)return;setData(d);setError("");setLastUpdated(new Date().toLocaleTimeString("fr-FR",{timeZone:"Africa/Libreville"}))}
  catch(e){if(token===generation.current)setError(e instanceof Error?e.message:"Chargement impossible.")}
  finally{if(token===generation.current){pending.current=false;if(queued.current){queued.current=false;void load()}}}
 },[edition]);
 useEffect(()=>{const id=new URLSearchParams(window.location.search).get("edition");if(id)setEdition(id);},[]);
 useEffect(()=>{pending.current=false;queued.current=false;setData(null);setLastUpdated("");void load();const focus=()=>{if(!document.hidden)void load()};const timer=window.setInterval(focus,2000);window.addEventListener("focus",focus);document.addEventListener("visibilitychange",focus);return()=>{++generation.current;pending.current=false;queued.current=false;window.clearInterval(timer);window.removeEventListener("focus",focus);document.removeEventListener("visibilitychange",focus)}},[load]);
 useNewsroomRealtime(()=>void load(),["production_public_messages","production_alerts"]);
 return <><PageHeader eyebrow="Antenne · TV+ Afrique" title="Messages du public, invités et sondages" description="Réactions reçues pendant les émissions." actions={<div className="flex flex-wrap gap-2"><button className="aos-chip" onClick={()=>void load()}>Actualiser</button>{admin&&<Link className="aos-chip" href="/production/public/contacts">Contacts WhatsApp</Link>}</div>}/><div className="craft stack">
 {error&&<p role="alert" className="rounded-xl bg-red-50 p-4 text-red-800">{error}</p>}
 {!data&&!error&&<p role="status">Chargement des messages…</p>}
 {data&&<><div className="row"><select aria-label="Édition sélectionnée" className="rounded-lg border p-2" value={current} onChange={e=>{setEdition(e.target.value);setSaved([])}}>{!data.scoped?<option value="">Toutes les éditions</option>:null}{data.editions.map(e=><option key={e.id} value={e.id}>{e.air_date} · {e.name}</option>)}</select><Link className="aos-chip" href={"/production/conducteurs"+(current?"?edition="+encodeURIComponent(current):"")}>Conducteur</Link><span className="self-center text-sm text-slate-600" role="status">Actualisation automatique {lastUpdated&&"· "+lastUpdated}</span></div>
 <div className="stats"><article>Messages reçus<b>{data.messageCount??"—"}</b></article><article>Sélection locale<b>{saved.length}</b></article><article>Invités de l’édition<b>{guests?.length??"—"}</b></article><article>Votes des sondages<b>{polls?.every(p=>p.result)?polls.reduce((n,p)=>n+(p.result?.total??0),0):"—"}</b></article></div>
 <div className="split"><section className="rounded-xl border bg-white p-5"><div className="flex justify-between gap-2"><h2 className="text-xl font-bold">Messages du public</h2><span>{data.messageCount??"—"} reçu(s)</span></div>
 {data.messagesUnavailable?<p className="mt-3 text-amber-800">Le registre des messages est temporairement indisponible.</p>:<><input className="my-3 w-full rounded-lg border p-2" placeholder="Rechercher un message" value={search} onChange={e=>setSearch(e.target.value)}/><p>{saved.length} sélectionné(s) · {data.messages.length} derniers messages</p>{data.messages.filter(m=>[m.name,m.recipient,m.body].join(" ").toLowerCase().includes(search.toLowerCase())).map(m=><article key={m.id} data-picked={saved.includes(m.id)} className="my-3 rounded-lg border p-3"><div className="flex justify-between gap-2"><b>{m.name||"Anonyme"}</b><time className="text-xs text-slate-500" dateTime={m.created_at}>{new Date(m.created_at).toLocaleString("fr-FR",{timeZone:"Africa/Libreville"})}</time></div><p>{m.recipient}</p><p className="whitespace-pre-wrap break-words">{m.body}</p><button className="aos-chip mt-3" aria-pressed={saved.includes(m.id)} onClick={()=>setSaved(s=>s.includes(m.id)?s.filter(x=>x!==m.id):[...s,m.id])}>{saved.includes(m.id)?"Retirer":"Sélectionner"}</button></article>)}{!data.messages.length&&<p>Aucun message enregistré.</p>}</>}
 </section><aside className="stack">
 {current?<><section className="sheet"><EditionQR key={current} id={current} canManage={canManage}/></section>
 {guestsAllowed&&<section className="sheet stack"><div className="row"><h2>Invités de l’édition</h2><Link href="/production/invites">Supervision ↗</Link></div>{guests?guests.length?guests.map(g=><div className="row" key={g.id}><strong>{g.name}</strong><span className="tag">{GUEST_STAGES.find(s=>s.value===g.stage)?.label}</span></div>):<p>Aucun invité lié.</p>:<p>Suivi indisponible.</p>}</section>}
 {canManage&&<section className="sheet stack"><div className="row"><h2>Résultats</h2><EditionPolls key={current} id={current}/></div>{polls?polls.length?polls.map(p=><article className="stack" key={p.id}><b>{p.question}</b>{p.result?.candidates.map(c=><div key={c.name}>{c.name} · {c.votes} voix<progress aria-label={c.name} value={c.votes} max={p.result?.total||1}/></div>)}</article>):<p>Aucun sondage.</p>:<p>Résultats indisponibles.</p>}</section>}</>:<p className="sheet">Sélectionnez une édition pour accéder à son QR et aux informations du plateau.</p>}
 <section className="rounded-xl border bg-white p-5"><h2 className="text-xl font-bold">Alertes info</h2><button type="button" className="aos-chip" onClick={()=>window.dispatchEvent(new CustomEvent("aos:communication",{detail:{}}))}>Proposer une alerte</button>{data.alerts.map(a=><article key={a.id} className="my-3 rounded-lg border p-3"><b>{a.title}</b><p>{a.detail}</p><small>{a.severity}</small></article>)}{!data.alerts.length&&<p>Aucune alerte active.</p>}</section></aside></div></>}
 </div></>;
}
