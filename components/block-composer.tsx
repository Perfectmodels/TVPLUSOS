"use client";
import {useState} from "react";
import {SequenceComposer} from "./sequence-composer";
import {at,elapsed,line,type Line,type Kind} from "@/lib/rundown";
type Block={id:string;title:string;rows:Line[]};
const defaults=(types:Kind[])=>types.map(k=>({...line(k),title:k}));
const uid=()=>crypto.randomUUID();
function fromRows(rows:Line[]):Block[]{
 const blocks:Block[]=[];
 for(const r of rows){const id=r.blockId??"legacy";let b=blocks.find(x=>x.id===id);if(!b){b={id,title:r.blockTitle??"Déroulé général",rows:[]};blocks.push(b);}b.rows.push(r);}
 return blocks;
}
const button="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-navy";
export function BlockComposer({rows,update,start,target}:{rows:Line[];update:(rows:Line[])=>void;start:string;target:number}){
 const [blocks,setBlocks]=useState<Block[]>(()=>fromRows(rows));
 const [drag,setDrag]=useState(-1);
 const total=blocks.reduce((a,b)=>a+b.rows.reduce((s,r)=>s+r.seconds,0),0);
 function change(next:Block[]){setBlocks(next);update(next.flatMap(b=>b.rows.map(r=>({...r,blockId:b.id,blockTitle:b.title.trim()}))));}
 function add(title:string,types:Kind[]){change([...blocks,{id:uid(),title,rows:defaults(types)}]);}
 function move(a:number,b:number){if(a<0||b<0||b>=blocks.length||a===b)return;const copy=[...blocks];copy.splice(b,0,...copy.splice(a,1));change(copy);}
 let offset=0;
 return <section className="space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:p-5">
 <div className="flex flex-wrap justify-between gap-3"><div><h3 className="text-xl font-bold text-navy">Construction de l’édition</h3><p className="text-sm text-slate-500">{blocks.length} blocs · {rows.length} séquences · {elapsed(total)} min programmées</p></div><b className={total>target?"text-red-700":"text-blue-700"}>{target>0?(total>target?"Dépassement ":"Temps disponible ")+elapsed(Math.abs(target-total)):"Définissez la durée"}</b></div>
 {target>0&&<progress className="w-full" max={target} value={Math.min(total,target)}/>}
 {!blocks.length&&<button type="button" className={button} onClick={()=>change([{id:uid(),title:"Ouverture et actualité",rows:defaults(["Générique","Ouverture","Titres","Reportage"])},{id:uid(),title:"Thématique 1",rows:defaults(["Lancement","Reportage","Invité plateau","Débat","Duplex","Conclusion"])},{id:uid(),title:"Clôture",rows:defaults(["Conclusion","Générique"])}])}>Créer une structure magazine</button>}
 {blocks.map((b,i)=>{const begin=offset;const seconds=b.rows.reduce((s,r)=>s+r.seconds,0);offset+=seconds;
 return <article key={b.id} className="rounded-xl border bg-white p-3 space-y-3" onDragOver={e=>{if(drag>=0)e.preventDefault();}} onDrop={e=>{if(drag>=0){e.preventDefault();move(drag,i);setDrag(-1);}}}>
 <div className="flex flex-wrap items-center gap-2"><span draggable onDragStart={e=>{e.dataTransfer.setData("text/plain",String(i));setDrag(i);}} onDragEnd={()=>setDrag(-1)} className="cursor-grab text-slate-500">⠿ {i+1}</span><input aria-label="Nom du bloc" required maxLength={120} className="min-w-32 flex-1 rounded-lg border p-2 font-semibold" value={b.title} onChange={e=>change(blocks.map(x=>x.id===b.id?{...x,title:e.target.value}:x))}/><small className="tabular-nums">{at(start,begin)} — {at(start,offset)}</small><button className={button} type="button" disabled={!i} onClick={()=>move(i,i-1)}>↑</button><button className={button} type="button" disabled={i===blocks.length-1} onClick={()=>move(i,i+1)}>↓</button><button className={button} type="button" onClick={()=>{if(!b.rows.length||window.confirm("Retirer ce bloc et ses séquences du brouillon ?"))change(blocks.filter(x=>x.id!==b.id));}}>Retirer</button></div>
 <SequenceComposer rows={b.rows} update={next=>change(blocks.map(x=>x.id===b.id?{...x,rows:next}:x))} start={start} offset={begin} target={0}/>
 </article>})}
 <div className="flex flex-wrap gap-2"><button type="button" className={button} onClick={()=>add("Ouverture",["Générique","Ouverture","Titres"])}>+ Ouverture</button><button type="button" className={button} onClick={()=>add("Thématique "+(blocks.filter(b=>b.title.startsWith("Thématique")).length+1),["Lancement","Reportage","Interview","Débat","Conclusion"])}>+ Thématique</button><button type="button" className={button} onClick={()=>add("Actualité",["Lancement","Reportage"])}>+ Actualité</button><button type="button" className={button} onClick={()=>add("Clôture",["Conclusion","Générique"])}>+ Clôture</button><button type="button" className={button} onClick={()=>add("Bloc libre",["Autre"])}>+ Bloc libre</button></div>
 <p className="text-xs text-slate-500">Chaque bloc contient ses séquences. Les horaires se recalculent automatiquement lorsque vous déplacez un bloc ou modifiez une durée.</p>
 </section>;
}
