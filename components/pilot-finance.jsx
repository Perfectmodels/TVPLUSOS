"use client";
import {useState} from "react";

const palette=["#153bff","#00b397","#ffcc00","#b4adff","#ed6875","#0980ab"];
const number=n=>Math.round(n).toLocaleString('fr-FR');
export function PilotFinance({period,flows,show,all,filterService}){
 const [hover,setHover]=useState(null);
 const [year,month]=period.split('-').map(Number);
 const days=new Date(year,month,0).getDate()||31;
 const values=flows.map(({rows})=>{
  const series=Array(days).fill(0);
  for(const row of rows)series[Number(row.date.slice(8,10))-1]+=Number(row.amount)||0;
  return series;
 });
 const max=Math.max(1,...values.flat()),unit=10**Math.floor(Math.log10(max));
 const ceiling=Math.ceil(max/unit)*unit;
 const x=i=>100*i/(days-1),y=n=>100-100*n/ceiling;
 const groups=new Map();
 for(const r of flows[1].rows){
  const name=r.service||'Non renseigné';
  groups.set(name,(groups.get(name)||0)+Number(r.amount||0));
 }
 let start=0;
 const slices=[...groups].sort((a,b)=>b[1]-a[1]).map(([name,value],i)=>{
  const percent=flows[1].value?100*value/flows[1].value:0;
  const angle=start;start+=percent;
  return {name,value,percent,color:palette[i%palette.length],angle};
 });
 const rows=flows.flatMap(f=>f.rows).sort((a,b)=>b.date.localeCompare(a.date));
 return <>
 <div className="pf-grid">
 <section className="pf-chart">
 <div className="pf-legend">{flows.map((m,i)=><button key={m.key} onClick={m.onOpen} aria-label={'Consulter '+m.label}><i style={{background:palette[i]}}/>{m.label} <b>{number(m.value)} F</b></button>)}</div>
 {rows.length?<div className="pf-plot">
 {[0,1,2,3,4].map(i=><span key={i} style={{bottom:i*25+'%'}}>{number(ceiling*i/4)}</span>)}
 <svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="Recettes et dépenses quotidiennes en FCFA">
 {values.map((series,i)=>{
 const points=series.map((n,j)=>x(j)+','+y(n)).join(' ');
 return <g key={i}><polygon points={'0,100 '+points+' 100,100'} fill={palette[i]} opacity=".075"/><polyline points={points} vectorEffect="non-scaling-stroke" strokeWidth="2.6" stroke={palette[i]} fill="none"/></g>
 })}
 </svg>
 {values[0].map((_,j)=><button key={j} type="button" style={{left:x(j)+'%',width:100/days+'%'}} onMouseEnter={()=>setHover(j)} onMouseLeave={()=>setHover(null)} onFocus={()=>setHover(j)} onBlur={()=>setHover(null)} onClick={()=>setHover(j)} aria-label={'Jour '+(j+1)+' · Recettes '+number(values[0][j])+' · Dépenses '+number(values[1][j])}>{j%5===0&&j<days-3||j===days-1?<small>{j+1}</small>:null}</button>)}
 {hover!=null&&hover<days&&<output>{hover+1}/{month} · Recettes {number(values[0][hover])} F · Dépenses {number(values[1][hover])} F</output>}
 </div>:<p className="py-8">Aucun mouvement ce mois.</p>}
 </section>
 <section className="pf-breakdown">
 {flows[1].value>0?<><button className="pf-ring rounded-full" onClick={flows[1].onOpen} style={{background:'conic-gradient('+slices.map(s=>s.color+' '+s.angle+'% '+(s.angle+s.percent)+'%').join(',')+')'}}><span>Dépenses</span></button>
 <div>{slices.map(s=><button key={s.name} title={number(s.value)+' FCFA'} onClick={()=>filterService(s.name)}><i style={{background:s.color}}/>{s.name} <b>{s.percent.toLocaleString('fr-FR',{maximumFractionDigits:1})} %</b></button>)}</div></>:<p>Aucune dépense ce mois.</p>}
 </section>
 </div>
 <div className="pf-heading"><h2>Dernières opérations</h2><button onClick={all}>Tout voir →</button></div>
 <div className="pf-recent"><table><thead><tr>{['Date','Libellé','Service','Statut','Montant (FCFA)'].map(h=><th key={h}>{h}</th>)}</tr></thead>
 <tbody>{rows.slice(0,6).map(r=><tr key={r.id} onClick={()=>show('transactions',r)}>
 <td>{new Date(r.date+'T12:00:00').toLocaleDateString('fr-FR',{dateStyle:'medium'})}</td>
 <td><button onClick={e=>{e.stopPropagation();show('transactions',r)}}>{r.title||r.type}</button></td>
 <td>{r.service||'—'}</td><td><i style={{background:r.status==='Rapproché'?palette[1]:r.status==='Écart relevé'?'#da263b':palette[0]}}/>{r.status||'—'}</td>
 <td>{r.type==='Recette'?'+':'−'} {number(r.amount)}</td></tr>)}</tbody></table></div>
 </>
}
