"use client";
import {useState} from "react";
import {GUEST_STAGES} from "@/lib/production";
export type Person={id:string;name:string;occupation:string;phone?:string;email?:string};
type Visit={speaker_id:string;conductor_id:string|null;legacy_conductor:string|null;legacy_sequence:string|null;milestones:Record<string,string>};
export type Directory={people:Person[];editions:{id:string;name:string;air_date:string}[];history:Visit[];live:{speaker_id:string;air_date:string;show_name:string;stage:string}[]};
const clean=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
const phases=[["invitation","Invitation"],["confirmation","Confirmation"],["qr","QR"],["trajet","En chemin"],["accueil","Accueil"],["attente","Attente"],["maquillage","Maquillage"],["pret","Prêt"],["plateau","Plateau"],["fin","Fin"]];
export function SpeakerDirectory({data,select,changeDate,manage}:{data:Directory;select:(p:Person)=>void;changeDate:(day:string)=>void;manage:boolean}){
 const [search,query]=useState("");
 const [id,pick]=useState("");
 const people=data.people.filter(p=>clean(p.name+" "+p.occupation).includes(clean(search.trim())));
 const person=people.find(p=>p.id===id)??people[0];
 const groups=new Map<string,Visit[]>();
 for(const v of data.history.filter(v=>v.speaker_id===person?.id)){
  const key=v.conductor_id??"non-relie-"+(v.legacy_conductor??v.legacy_sequence??groups.size);
  groups.set(key,[...(groups.get(key)??[]),v]);
 }
 const active=data.live.filter(v=>v.speaker_id===person?.id);
 return <section className="rounded-2xl border bg-white p-5 shadow-sm">
 <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-bold text-navy">Répertoire des intervenants · {data.people.length}</h2>
 <input type="search" className="w-full rounded-xl border p-3 sm:max-w-sm" placeholder="Rechercher un nom ou une fonction" aria-label="Rechercher un intervenant" value={search} onChange={e=>query(e.target.value)}/></div>
 <div className="grid gap-4 md:grid-cols-[minmax(230px,1fr)_2fr]">
 <div className="max-h-56 overflow-auto rounded-xl border md:max-h-80">{people.map(p=><button type="button" key={p.id} aria-pressed={person?.id===p.id} onClick={()=>pick(p.id)} className={"block w-full border-b p-3 text-left text-sm "+(person?.id===p.id?"bg-blue-50 text-blue-900":"hover:bg-slate-50")}><strong>{p.name}</strong><span className="block text-slate-600">{p.occupation}</span></button>)}{!people.length&&<p className="p-4">Aucun résultat</p>}</div>
 {person&&<div className="min-w-0 rounded-xl bg-slate-50 p-4"><div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="text-xl font-bold">{person.name}</h3><p className="break-words text-sm text-slate-600">{[person.occupation,person.phone,person.email].filter(Boolean).join(" · ")}</p></div>
 {manage&&<button className="rounded-xl bg-blue-700 px-4 py-3 text-sm font-semibold text-white" onClick={()=>select(person)}>Préparer une invitation</button>}</div>
 <h4 className="mb-2 mt-5 text-sm font-bold">Parcours par édition</h4>
 <div className="max-h-60 space-y-2 overflow-auto">
 {!groups.size&&!active.length&&<p className="text-sm text-slate-600">Aucun passage enregistré.</p>}
 {active.map((v,i)=><button type="button" className="block w-full rounded-lg border bg-white p-3 text-left text-sm" key={i} onClick={()=>changeDate(v.air_date)}>{v.air_date} · {v.show_name} · {GUEST_STAGES.find(x=>x.value===v.stage)?.label} →</button>)}
 {Array.from(groups).sort(([a],[b])=>(data.editions.find(e=>e.id===b)?.air_date??"").localeCompare(data.editions.find(e=>e.id===a)?.air_date??"")).map(([key,visits])=>{
 const edition=data.editions.find(e=>e.id===key);
 return <details key={person.id+key} className="rounded-lg border bg-white p-3 text-sm">
 <summary className="cursor-pointer font-semibold">{edition?edition.air_date+" · "+edition.name:"Édition non identifiée"} · {visits.length} passage(s)</summary>
 {visits.map((v,i)=><div className="mt-2 border-t pt-2" key={i}><b>{v.legacy_sequence?"Séquence n°"+v.legacy_sequence:"Passage "+(i+1)}</b>{phases.filter(([k])=>v.milestones[k]).map(([k,label])=><div className="flex flex-wrap justify-between gap-2 text-slate-600" key={k}><span>{label}</span><time>{v.milestones[k]}</time></div>)}</div>)}</details>})}</div>
 </div>}</div></section>
}