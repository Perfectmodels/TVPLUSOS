"use client";

import { useEffect, useState } from "react";
import { PageHeader } from "@/components/page-header";
import { AnimatedCount } from "@/components/animated-count";

type Feed = {
  editions: {id:number;label:string}[];
  selected:number|null;
  count:number;
  messages:{id:number;name:string|null;recipient:string|null;body:string;at:string|null}[];
  alerts:{id:number;title:string;body:string;level:string;label:string}[];
};
const source="https://tvplusaos.com";
const clock=new Intl.DateTimeFormat("fr-FR",{timeZone:"Africa/Libreville",hour:"2-digit",minute:"2-digit",second:"2-digit"});

export default function AudiencePage(){
  const [feed,setFeed]=useState<Feed|null>(null);
  const [edition,choose]=useState(()=>{
    if(typeof window==="undefined") return "";
    const id=new URLSearchParams(window.location.search).get("edition")||"";
    return /^\d+$/.test(id)?id:"";
  });
  const [search,filter]=useState("");
  const [saved,save]=useState<number[]>([]);
  const [onlySaved,limit]=useState(false);
  const [error,fail]=useState(false);
  const [stamp,mark]=useState("");
  const [run,reload]=useState(0);
  useEffect(()=>{
    let alive=true;
    let timer:number;
    let controller=new AbortController();
    async function read(){
      if(!document.hidden){
        controller=new AbortController();
        const timeout=window.setTimeout(()=>controller.abort(),12000);
        try {
          const res=await fetch(source+"/antenne/flux-v2"+(edition?"?edition="+encodeURIComponent(edition):""),{
            credentials:"include",cache:"no-store",headers:{Accept:"application/json"},signal:controller.signal
          });
          if(!res.ok) throw Error();
          const next:Feed=await res.json();
          if(!Array.isArray(next.messages)||!Array.isArray(next.alerts)||!Array.isArray(next.editions)) throw Error();
          if(alive){
            setFeed(next);
            if(next.selected&&edition!==String(next.selected)) choose(String(next.selected));
            fail(false);
            mark(clock.format(new Date()));
          }
        } catch {
          if(alive){setFeed(null);fail(true);}
        } finally {window.clearTimeout(timeout);}
      }
      if(alive) timer=window.setTimeout(read,15000);
    }
    void read();
    return ()=>{alive=false;controller.abort();window.clearTimeout(timer);};
  },[edition,run]);
  const rows=feed?.messages.filter(m=>(!onlySaved||saved.includes(m.id))&&
    [m.name,m.recipient,m.body].join(" ").toLocaleLowerCase("fr").includes(search.trim().toLocaleLowerCase("fr")))??[];
  return <>
    <PageHeader eyebrow="Antenne · TV+ Afrique" title="Messages du public" description="Sélection pour le plateau et alertes info de la rédaction."
      actions={<button type="button" className="aos-chip" onClick={()=>{fail(false);reload(v=>v+1)}}>Actualiser</button>}/>
    <div className="p-4 md:p-8 space-y-5">
      {error && <div role="alert" className="rounded-xl bg-amber-50 p-5 text-amber-800">
        Flux indisponible. Vérifiez votre session sur <a className="underline" href={source+"/conducteurs/emission"} target="_blank" rel="noreferrer">TV+ AOS</a>, puis actualisez cette page.
      </div>}
      {!error&&!feed&&<p role="status">Connexion à la régie…</p>}
      {feed&&<>
        <div className="flex flex-wrap gap-3 items-center">
          <select className="rounded-xl border p-3 max-w-full" aria-label="Édition" value={edition} onChange={e=>{choose(e.target.value);setFeed(null);save([]);limit(false);filter("");}}>
            {!feed.editions.length&&<option value="">Aucune émission accessible</option>}
            {feed.editions.map(e=><option key={e.id} value={e.id}>{e.label}</option>)}
          </select>
          <span className="text-sm text-slate-500">Actualisé à {stamp} · Libreville</span>
          {feed.selected&&<a className="aos-chip" href={source+"/conducteurs/emission/"+feed.selected} target="_blank" rel="noreferrer">Conducteur et QR code ↗</a>}
        </div>
        <div className="grid gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(260px,1fr)]">
          <section className="rounded-xl bg-white p-5 border min-w-0">
            <h2 className="font-bold text-xl"><AnimatedCount value={feed.count}/> messages reçus</h2>
            <p className="text-sm text-slate-500 my-2">50 derniers messages au maximum. La sélection reste dans cet onglet et ne publie rien à l’antenne.</p>
            <div className="flex flex-wrap gap-2 mb-4">
              <input type="search" className="flex-1 rounded-lg border p-2" placeholder="Nom, destinataire, message" aria-label="Filtrer les messages" value={search} onChange={e=>filter(e.target.value)}/>
              <button className="aos-chip" aria-pressed={onlySaved} onClick={()=>limit(!onlySaved)}>Sélection ({feed.messages.filter(m=>saved.includes(m.id)).length})</button>
            </div>
            {!rows.length&&<p role="status">Aucun message à afficher.</p>}
            {rows.map(m=><article className="aos-message rounded-xl bg-slate-50 border p-4 mb-3 break-words" key={m.id}>
              <div className="flex flex-wrap items-center gap-3"><b>{m.name||"Anonyme"}</b>
                <small>{m.recipient} {m.at&&clock.format(new Date(m.at))}</small>
                <button className="aos-chip ml-auto" aria-pressed={saved.includes(m.id)}
                  onClick={()=>save(ids=>ids.includes(m.id)?ids.filter(i=>i!==m.id):[...ids,m.id])}>
                  {saved.includes(m.id)?"Retirer":"Sélectionner"}</button></div>
              <p className="whitespace-pre-wrap mt-2">{m.body}</p>
            </article>)}
          </section>
          <aside className="rounded-xl bg-white p-5 border self-start">
            <h2 className="font-bold text-xl">Alertes info · <AnimatedCount value={feed.alerts.length}/></h2>
            {!feed.alerts.length&&<p className="mt-3 text-slate-500">Aucune alerte active.</p>}
            {feed.alerts.map(a=><article key={a.id} className="mt-3 rounded-lg p-4 break-words" data-priority={a.level==="urgence"?"urgent":a.level}>
              <small>{a.label}</small><h3 className="font-bold">{a.title}</h3><p>{a.body}</p>
            </article>)}
          </aside>
        </div>
      </>}
    </div>
  </>;
}
