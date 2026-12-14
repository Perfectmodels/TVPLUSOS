"use client";

import { useState } from "react";
import { AnimatedCount } from "./animated-count";

const colors = ["#46e2ff","#7d9aff","#bb9aff","#49e6b3","#ffc466","#ff829d","#75c4ff"];
export function ActivityChart({ title, description, values }: {
  title: string; description: string; values: { label: string; value: number; color?: string }[];
}) {
  const [selected,pick] = useState("");
  const [ranked,rank] = useState(false);
  const items=values.map((v,i)=>({...v,tint:colors[i%colors.length]}));
  if(ranked) items.sort((a,b)=>b.value-a.value);
  const maximum=Math.max(1,...items.map(v=>v.value));
  const total=items.reduce((sum,v)=>sum+v.value,0);
  const current=items.find(v=>v.label===selected);
  let offset=0;
  return <figure className="aos-chart min-w-0 rounded-xl border border-slate-200 bg-white p-5">
    <figcaption className="flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0 flex-1"><h2 className="font-bold text-navy">{title}</h2><p className="mt-1 text-xs text-slate-500">{description}</p></div>
      <button type="button" className="aos-chip" aria-pressed={ranked} onClick={()=>rank(!ranked)}>Trier par volume</button>
    </figcaption>
    {!items.length ? <p role="status">Données indisponibles</p> : <div className="aos-plot">
      <button type="button" className="aos-ring" onClick={()=>pick("")} aria-label="Afficher toutes les catégories">
        <svg viewBox="0 0 120 120" aria-hidden="true">
          <circle cx="60" cy="60" r="57" fill="none" stroke="#42789d" strokeDasharray="1 3"/>
          <circle cx="60" cy="60" r="48" fill="none" stroke="#233c58" strokeWidth="9"/>
          {items.map(v=>{
            const length=total?100*v.value/total:0;
            const start=offset;
            offset+=length;
            return <circle key={v.label} cx="60" cy="60" r="48" fill="none" pathLength="100"
              stroke={v.tint} strokeWidth={current===v?12:9} opacity={!current||current===v?1:.22}
              strokeDasharray={length+" "+(100-length)} strokeDashoffset={-start} transform="rotate(-90 60 60)"/>;
          })}
        </svg>
        <span><b><AnimatedCount value={current?.value??total}/></b>{current?.label??"Total affiché"}</span>
      </button>
      <div className="min-w-0">{items.map(v=><button key={v.label} type="button" className="aos-bar"
        aria-pressed={current===v} onClick={()=>pick(current===v?"":v.label)}>
        <span>{v.label}</span><b><AnimatedCount value={v.value}/></b>
        <small>{total?(100*v.value/total).toLocaleString("fr-FR",{maximumFractionDigits:1})+" %":"—"}</small>
        <i aria-hidden="true"><span style={{backgroundColor:v.tint,width:(100*v.value/maximum)+"%"}} /></i>
      </button>)}</div>
    </div>}
    {items.length>0 && !total && <p className="text-sm text-slate-500">Aucune activité dans ce périmètre.</p>}
  </figure>;
}
