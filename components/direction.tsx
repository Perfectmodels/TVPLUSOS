"use client";
import {useEffect,useState,useRef} from "react";
import Link from "next/link";
import {authenticatedRequest} from "@/lib/api-client";
type Data={date:string;since:string;live?:string;subjects:number;done:number;delivered:number;attendance:number|null;guests:number|null;messages:number|null;bins:number[]|null;editions:{id:string;name:string;planned_start:string|null}[]};
export function Direction({links}:{links:{label:string;href:string}[]}){
 const [days,period]=useState(1),[data,set]=useState<Data|null>(null),[error,warn]=useState(""),[query,search]=useState("");
 const modal=useRef<HTMLDialogElement>(null);
 useEffect(()=>{
  const key=(e:KeyboardEvent)=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="k"){e.preventDefault();modal.current?.showModal()}};
  window.addEventListener("keydown",key);return()=>window.removeEventListener("keydown",key)
 },[]);
 useEffect(()=>{
  let active=true,busy=false;
  set(null);
  async function refresh(){
   if(busy)return;busy=true;
   try{const d=await authenticatedRequest("/api/dashboard/direction?days="+days) as Data;if(active){set(d);warn("")}}
   catch(e){if(active)warn(e instanceof Error?e.message:"Actualisation impossible.")}
   finally{busy=false}
  }
  void refresh();const timer=setInterval(()=>{if(!document.hidden)void refresh()},30000);
  return()=>{active=false;clearInterval(timer)}
 },[days]);
 const ready=data?data.done+data.delivered:0;
 const peak=Math.max(1,...(data?.bins??[]));
 return <section className="craft embedded stack direction">
 <header className="mesh stack"><div className="row"><span className="signal">{data?.live?"● En direct · "+data.live:"TV+ Afrique · Direction"}</span><button className="shortcut" onClick={()=>modal.current?.showModal()}>Rechercher un outil ⌘ K</button></div>
 <h1>Centre de pilotage éditorial et antenne</h1>
 <div className="row"><p>{data?.editions.length?data.editions.map(e=>e.name).join(" · "):data?"Aucune émission programmée aujourd’hui":"Suivi des éditions du jour"}</p>
 {links.some(l=>l.href==="/production/regie")&&<Link className="cta" href="/production/regie">Ouvrir la régie ↗</Link>}</div></header>
 <dialog ref={modal} className="sheet" aria-label="Rechercher un outil"><div className="stack"><div className="row"><h2>Accès rapide</h2><button onClick={()=>modal.current?.close()}>Fermer</button></div><input autoFocus type="search" aria-label="Rechercher un outil" placeholder="Rechercher…" value={query} onChange={e=>search(e.target.value)}/>{links.filter(l=>l.label.toLowerCase().includes(query.toLowerCase())).map(l=><Link key={l.href} href={l.href} onClick={()=>modal.current?.close()}>{l.label} ↗</Link>)}</div></dialog>
 {error&&<p role="alert">{error}</p>}
 <div className="stats">{[["Sujets livrés ou diffusés",data?ready+" / "+data.subjects:null],["Équipe présente",data?.attendance],["Invités actifs",data?.guests],["Messages du public",data?.messages]].map(([label,n])=><article key={label}>{label}<b>{n??"—"}</b></article>)}</div>
 <div className="split"><section className="sheet stack"><div className="row"><h2>Réactions du public</h2><div className="row">{[1,7,30].map(n=><button className="aos-chip" aria-pressed={n===days} key={n} onClick={()=>period(n)}>{n===1?"Aujourd’hui":n+" jours"}</button>)}</div></div>
 {data?.bins?<><div className="bars">{data.bins.map((v,i)=>{const label=(days===1?i*2+" h":new Date(Date.parse(data.since)+i*86400000).toISOString().slice(5,10))+" · "+v+" message(s)";return <span role="img" key={i} title={label} aria-label={label} style={{height:Math.max(1,v/peak*100)+"%"}}/>})}</div><div className="row"><small>{days===1?"00 h":data.since}</small><small>{days===1?"24 h":data.date}</small></div></>:<p>{data?"Répartition indisponible":"Chargement…"}</p>}</section>
 <section className="sheet stack"><h2>Avancement éditorial du jour</h2>{data&&[["À préparer",data.subjects-ready],["Livrés",data.delivered],["Diffusés",data.done]].map(([label,n])=><div key={label}><div className="row"><span>{label}</span><b>{n}</b></div><progress aria-label={String(label)} value={n} max={data.subjects||1}/></div>)}</section></div>
 </section>
}
