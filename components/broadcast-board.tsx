"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { authenticatedRequest } from "@/lib/api-client";
import { plannedSeconds } from "@/lib/show-catalog";
import { AnimatedCount } from "./animated-count";

type Schedule = {
  editions: { id:string; label:string }[];
  selected:string|null;
  count:number|null;
  target:number;
  sequences:{ id:string; title:string; seconds:number; live:boolean }[];
  alerts:{id:string; title:string; level:string}[];
};

function duration(seconds:number) {
  return Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0");
}

export function BroadcastBoard(){
  const [data,setData]=useState<Schedule|null>(null);
  const [edition,choose]=useState("");
  const [focus,pick]=useState<string|null>(null);
  const [failed,fail]=useState(false);
  const [version,retry]=useState(0);
  const [stamp,setStamp]=useState("");
  useEffect(()=>{
    let active=true;
    let timer:number;
    let request:AbortController|undefined;
    async function read(){
      if(!document.hidden){
        request=new AbortController();
        const timeout=window.setTimeout(()=>request?.abort(),25000);
        try{
          const list=await authenticatedRequest("/api/production/conductors",{signal:request.signal}) as {conductors:{id:string;name:string;air_date:string}[]};
          const selected=list.conductors.find(c=>c.id===edition)??list.conductors[0];
          const detail=selected?await authenticatedRequest("/api/production/conductors/"+encodeURIComponent(selected.id),{signal:request.signal}) as {subjects:{id:string;title:string;duration_seconds:number;live_state:string}[]}:null;
          const publicData=await authenticatedRequest("/api/production/public"+(selected?"?edition="+encodeURIComponent(selected.id):""),{signal:request.signal}).then(r=>r as {messageCount:number|null;alerts:{id:string;title:string;severity:string}[]}).catch(()=>null);
          const result:Schedule={editions:list.conductors.map(c=>({id:c.id,label:c.air_date+" · "+c.name})),selected:selected?.id??null,count:publicData?.messageCount??null,target:selected?plannedSeconds(selected.name)??0:0,sequences:detail?.subjects.map(s=>({id:s.id,title:s.title,seconds:s.duration_seconds,live:s.live_state==="antenne"}))??[],alerts:publicData?.alerts.map(a=>({id:a.id,title:a.title,level:a.severity}))??[]};
          if(!Array.isArray(result.sequences)||!Array.isArray(result.alerts)||!Array.isArray(result.editions)) throw Error();
          if(active){
            setData(result);
            setStamp(new Date().toLocaleTimeString("fr-FR",{timeZone:"Africa/Libreville"}));
            fail(false);
          }
        } catch {
          if(active){fail(true);setData(null);}
        } finally {window.clearTimeout(timeout);}
      }
      if(active) timer=window.setTimeout(read,30000);
    }
    void read();
    return ()=>{active=false;request?.abort();window.clearTimeout(timer)};
  },[edition,version]);

  if(!data) return <div className="rounded-xl border bg-white p-4 flex flex-wrap items-center gap-3 text-sm">
    <strong>Émissions et conducteurs</strong>
    {failed ? <><span>Flux indisponible</span>
      <Link className="aos-chip" href="/production/conducteurs">Ouvrir les conducteurs</Link>
      <button type="button" className="aos-chip" onClick={()=>{fail(false);retry(v=>v+1)}}>Réessayer</button></> : "Chargement…"}
  </div>;

  const total=data.sequences.reduce((sum,s)=>sum+s.seconds,0);
  const current=data.sequences.find(s=>s.id===focus)??data.sequences.find(s=>s.live)??data.sequences[0];
  const delta=data.target-total;
  return <section className="aos-track rounded-xl border bg-white p-5 space-y-4">
    <div className="flex flex-wrap justify-between gap-3 items-center">
      <div><h2 className="font-bold text-xl">Émissions et conducteurs</h2>
      <small className="text-slate-500">Éditions autorisées · Actualisé à {stamp}</small></div>
      <select aria-label="Conducteur" value={edition} className="border rounded-lg max-w-full p-2" onChange={event=>{
        choose(event.target.value);setData(null);pick(null);
      }}>
        <option value="">Dernière édition</option>
        {data.editions.map(e=><option key={e.id} value={e.id}>{e.label}</option>)}
      </select>
    </div>
    {data.selected ? <>
      <h3 className="font-semibold">{data.editions.find(v=>v.id===data.selected)?.label}</h3>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div>Séquences<b className="block text-xl text-cyan-300"><AnimatedCount value={data.sequences.length}/></b></div>
        <div>Durée prévue<b className="block text-xl tabular-nums">{duration(total)}</b></div>
        <div>{delta<0&&data.target>0?"Dépassement":"Temps disponible"}<b className={delta<0&&data.target>0?"block text-xl text-red-400":"block text-xl"}>{data.target>0?duration(Math.abs(delta)):"Cible non définie"}</b></div>
        <Link className="aos-chip" href={"/production/public?edition="+data.selected}>Messages du public <b className="block text-xl">{data.count===null?"—":<AnimatedCount value={data.count}/>}</b></Link>
      </div>
      {current&&<>
        <div className="flex gap-1 overflow-x-auto pb-2">
          {data.sequences.map((s,i)=><button key={s.id} type="button" style={{flex:Math.max(1,s.seconds)+" 0 0px"}}
            data-state={s.live?"antenne":"prevu"} aria-pressed={s.id===current.id} onClick={()=>pick(s.id)}
            aria-label={(i+1)+" "+s.title+" "+duration(s.seconds)} title={s.title}>{i+1}</button>)}
        </div>
        <p aria-live="polite">{current.live?"À l’antenne · ":""}{current.title} · {duration(current.seconds)}</p>
      </>}
      <Link className="inline-block text-cyan-300 underline" href={"/production/conducteurs?edition="+encodeURIComponent(data.selected)}>Ouvrir le conducteur</Link>
    </> : <p>Aucune émission accessible pour ce compte.</p>}
    {data.alerts.map(a=><Link className="block p-3 rounded-lg" key={a.id} data-priority={a.level==="urgent"?"urgent":a.level} href="/production/public">Alerte info · {a.title}</Link>)}
  </section>;
}
