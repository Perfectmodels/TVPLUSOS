"use client";

import {useState,useEffect} from "react";
import {authenticatedRequest} from "@/lib/api-client";

type Trend={days:string[];subjects:number[]|null;watch:number[]|null;shows:number[]|null};
function label(day:string){return day.slice(8)+"/"+day.slice(5,7);}
export function EditorialTrend({date,onDate,version}:{date:string;onDate:(date:string)=>void;version?:string}){
  const [range,setRange]=useState(7);
  const [data,setData]=useState<Trend|null>(null);
  const [failed,setFailed]=useState(false);
  const [point,pick]=useState<number|null>(null);
  useEffect(()=>{
    const stop=new AbortController();
    setFailed(false);
    void authenticatedRequest("/api/admin/tendance?date="+encodeURIComponent(date),{signal:stop.signal})
      .then(payload=>{if(!stop.signal.aborted)setData(payload as Trend)})
      .catch(()=>{if(!stop.signal.aborted){setData(null);setFailed(true)}});
    return ()=>stop.abort();
  },[date,version]);
  if(!data||data.days[29]!==date) return <section className="desk-trend" role="status">{failed?"Historique indisponible":"Chargement de l’activité…"}</section>;
  const days=data.days.slice(-range);
  const series=[{name:"Sujets créés",color:"#007dd6",values:data.subjects?.slice(-range)},
    {name:"Veille",color:"#168975",values:data.watch?.slice(-range)}];
  const max=Math.max(1,...series.flatMap(s=>s.values||[]));
  const focus=Math.max(0,Math.min(days.length-1,point??range-1));
  const shows=data.shows?.slice(-7);
  const peak=Math.max(1,...(shows||[]));
  return <>
    <section className="desk-trend">
      <div className="desk-row"><h2>Activité éditoriale</h2>
        <div>{[7,14,30].map(n=><button key={n} aria-pressed={n===range} onClick={()=>{pick(null);setRange(n)}}>{n} j</button>)}</div>
      </div>
      <div className="desk-legend"><b>{label(days[focus])}</b>{series.map(s=><span key={s.name}><i style={{background:s.color}}/>{s.name} <b>{s.values?.[focus]??"—"}</b></span>)}</div>
      <div className="desk-curve">
        <svg viewBox="0 0 400 146" preserveAspectRatio="none" aria-hidden="true">
          {[10,52,94,136].map(y=><path key={y} d={"M0 "+y+"H400"} stroke="#d5e5e7" strokeDasharray="3 4"/>)}
          {series.map(s=>{
            if(!s.values)return null;
            const pts=s.values.map((v,i)=>[4+392*i/(range-1),136-126*v/max]);
            let d="M"+pts[0].join(" ");
            for(let i=1;i<pts.length;i++){
              const [x,y]=pts[i], [px,py]=pts[i-1], mid=(x+px)/2;
              d+=" C"+mid+" "+py+" "+mid+" "+y+" "+x+" "+y;
            }
            return <g key={s.name+range+date}><path d={d} fill="none" strokeWidth="2" stroke={s.color} pathLength="1" className="desk-line" vectorEffect="non-scaling-stroke"/>
              <circle cx={pts[focus][0]} cy={pts[focus][1]} r="3" fill={s.color}/></g>
          })}
        </svg>
        {days.map((day,i)=><button key={day} onFocus={()=>pick(i)} onMouseEnter={()=>pick(i)} onClick={()=>pick(i)}
          aria-label={label(day)+" "+series.map(s=>s.name+" "+(s.values?.[i]??"indisponible")).join(", ")} />)}
      </div>
      <div className="desk-row">{days.filter((_,i)=>i===range-1||i%Math.ceil(range/5)===0&&i<range-2).map(d=><small key={d}>{label(d)}</small>)}</div>
      <small>Sources V2 · Sujets non archivés et éléments de veille</small>
    </section>
    <section className="desk-week">
      <div className="desk-row"><h2>Émissions</h2><small>7 jours</small></div>
      <div className="desk-bars">{data.days.slice(-7).map((day,i)=><button key={day} onClick={()=>onDate(day)} aria-pressed={day===date} aria-label={label(day)+" · "+(shows?.[i]??"—")+" émissions"}>
        {new Date(day+"T12:00:00Z").toLocaleDateString("fr-FR",{weekday:"narrow"})}<b>{day.slice(8)}</b>
        <span>{shows?.[i]??"—"}<i style={{height:(shows?shows[i]/peak*90:0)+"px"}}/></span></button>)}</div>
      <small>{shows?"Choisir un jour pour voir sa programmation":"Programmation indisponible"}</small>
    </section>
  </>;
}
