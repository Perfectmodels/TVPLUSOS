import type { ReactNode } from "react";

type Item = {label:string; value:number|null; detail?:ReactNode; action?:ReactNode; onOpen?:()=>void};
export function VisualLedger({title,items,format,cones=false}:{title:string;items:Item[];format?:(n:number)=>string;cones?:boolean}){
 const peak=Math.max(1,...items.map(m=>Math.abs(m.value??0)));
 return <div className="ledger">
 <table><caption>{title}</caption>
 <thead><tr><th>Indicateur</th><th>Valeur</th><th>Suivi</th></tr></thead>
 <tbody>{items.map((m,i)=><tr key={m.label+i}>
 <th scope="row">{m.label}
 <div className="scale" aria-hidden="true"><div style={{width:Math.abs(m.value??0)/peak*100+"%",background:["#2459eb","#07967b","#e79016","#735ade"][i%4]}}/></div></th>
 <td>{m.value===null?"—":format?format(m.value):m.value.toLocaleString("fr-FR")}</td>
 <td>{m.detail} {m.action} {m.onOpen&&<button type="button" onClick={m.onOpen} aria-label={"Voir "+m.label}>Voir →</button>}</td></tr>)}</tbody></table>
 {cones&&peak>0&&items.some(m=>m.value)&&<div className="cones">{items.map((m,i)=><button type="button" key={m.label} onClick={m.onOpen} aria-label={"Consulter "+m.label}>
 <div style={{height:120*Math.abs(m.value??0)/peak,background:i?"linear-gradient(90deg,#076b61,#21cbaa,#076b61)":"linear-gradient(90deg,#153db0,#599dff,#153db0)"}}/>
 {m.label}</button>)}</div>}
 </div>
}
