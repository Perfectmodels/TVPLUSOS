"use client";

import {confirmAction} from "@/components/action-confirmation";
import {editionName} from "@/lib/show-catalog";
import {useEffect,useState} from "react";
import {authenticatedRequest} from "@/lib/api-client";
import {at,elapsed,isKind,kinds,line,requiresResponsible,sequenceFields,validLine,type Line} from "@/lib/rundown";
import {pendingAssignments} from "@/lib/ai-conductor";
import {SequenceDialog} from "./sequence-dialog";
type Staff={id:string;nom:string;matricule:string};
type Speaker={id:string;name:string;occupation:string};
type Edition={id:string;name:string;air_date:string;planned_start?:string|null;edition_theme?:string};
type Draft={rows:Line[];version:string;model:string;target:number};
const button="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-navy disabled:opacity-40";
const field="w-full rounded-lg border border-slate-300 bg-white p-2.5 text-sm text-slate-900";
export function AiConductorDialog({edition,target,onClose,onApplied,separate}:{separate:boolean;edition:Edition;target:number;onClose:()=>void;onApplied:()=>void|Promise<void>}){
 const [brief,setBrief]=useState(edition.edition_theme??""),[rows,setRows]=useState<Line[]>([]),[version,setVersion]=useState(""),[model,setModel]=useState(""),[busy,setBusy]=useState<"generate"|"apply"|null>(null),[error,setError]=useState(""),[directoryError,setDirectoryError]=useState(""),[directoryLoading,setDirectoryLoading]=useState(true),[retry,setRetry]=useState(0),[staff,setStaff]=useState<Staff[]>([]),[speakers,setSpeakers]=useState<Speaker[]>([]);
 const endpoint="/api/production/conductors/"+encodeURIComponent(edition.id)+"/ai";
 const total=rows.reduce((sum,r)=>sum+r.seconds,0),pending=pendingAssignments(rows);
 const ready=rows.length>0&&total===target&&!pending&&rows.every(validLine);
 const start=(edition.planned_start??edition.name.split(" · ")[1]??"").slice(0,5);
 useEffect(()=>{const stop=new AbortController();setDirectoryLoading(true);setDirectoryError("");void authenticatedRequest("/api/production/sequence-directory",{signal:stop.signal}).then(value=>{if(stop.signal.aborted)return;const d=value as {journalists:Staff[];speakers:Speaker[]};setStaff(d.journalists??[]);setSpeakers(d.speakers??[])}).catch(e=>{if(!stop.signal.aborted)setDirectoryError(e instanceof Error?e.message:"Répertoire indisponible.")}).finally(()=>{if(!stop.signal.aborted)setDirectoryLoading(false)});return()=>stop.abort()},[retry]);
 async function dismiss(){if(!busy&&(!rows.length||await confirmAction("Abandonner ce brouillon IA non enregistré ?")))onClose()}
 function update(i:number,patch:Partial<Line>){setRows(old=>old.map((r,n)=>n===i?{...r,...patch}:r))}
 function move(i:number,d:number){setRows(old=>{if(i+d<0||i+d>=old.length)return old;const next=[...old];[next[i],next[i+d]]=[next[i+d],next[i]];return next})}
 async function generate(){if(busy||(!brief.trim()&&!separate))return;if(rows.length&&!await confirmAction("Remplacer uniquement ce brouillon IA non enregistré ?"))return;setBusy("generate");setError("");try{const data=await authenticatedRequest(endpoint,{method:"POST",timeoutMs:45000,body:JSON.stringify({action:"generate",brief,...(separate?{mode:"improve"}:{})})}) as Draft;if(!Array.isArray(data.rows)||typeof data.version!=="string"||data.target!==target)throw Error("Le créneau a changé. Fermez puis actualisez le conducteur.");setRows(data.rows);setVersion(data.version);setModel(data.model)}catch(e){setError(e instanceof Error?e.message:"Génération impossible.")}finally{setBusy(null)}}
 async function apply(){if(!ready||busy)return;setBusy("apply");setError("");try{if(separate){
 const subtitle="Variante IA "+new Date().toISOString().slice(11,19);
 const name=editionName(edition.name.split(" · ")[0],start,target/60,subtitle);
 const result=await authenticatedRequest("/api/production/conductors",{method:"POST",body:JSON.stringify({name,airDate:edition.air_date,start,minutes:target/60,showId:"custom",subtitle,opening:rows.find(r=>r.kind==="Ouverture")?.script||"",closing:[...rows].reverse().find(r=>r.kind==="Conclusion")?.script||"",sequences:rows})}) as {conductor:{id:string}};
 window.location.assign("/production/conducteurs/"+encodeURIComponent(result.conductor.id));return;
 }const r=await authenticatedRequest(endpoint,{method:"POST",body:JSON.stringify({action:"apply",rows,version})}) as {inserted:number};if(r.inserted!==rows.length)throw Error("Enregistrement non confirmé.");await onApplied()}catch(e){setError(e instanceof Error?e.message:"Enregistrement impossible.")}finally{setBusy(null)}}
 let offset=0;
 return <SequenceDialog onDismiss={dismiss} busy={!!busy}><section className="space-y-4 p-5">
 <header className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b bg-white pb-3"><div><p className="text-xs font-semibold text-blue-700">TV+ Afrique · Assistant IA</p><h2 id="sequence-dialog-title" className="text-xl font-bold text-navy">{separate?"Améliorer le conducteur":"Générer le conducteur"}</h2><p className="mt-1 text-sm text-slate-600">{edition.name} · {edition.air_date}</p><p className="text-sm font-semibold">{elapsed(target)} min de programme</p></div><button type="button" disabled={!!busy} onClick={dismiss} className={button}>Fermer</button></header>{separate&&<p className="rounded-lg bg-blue-50 p-3 text-blue-900">Le modèle analyse les séquences et textes existants. Une édition spéciale distincte sera créée à la même date ; les séquences originales resteront intactes.</p>}
 <label className="block space-y-1 text-sm font-semibold">Sujets et thèmes de l’émission<textarea className={field} rows={5} maxLength={3000} value={brief} onChange={e=>setBrief(e.target.value)} disabled={!!busy} placeholder="Collez les sujets, les faits vérifiés, les angles, les débats à prévoir et vos indications d’antenne…"/></label>
 <p className="text-xs text-slate-600">Groq · GPT-OSS 120B. Le brouillon est modifiable ; aucune affectation ni réservation n’est inventée. Les faits restent à vérifier avant diffusion.</p>
 <button type="button" className="w-full rounded-lg bg-navy px-4 py-3 font-bold text-white disabled:opacity-50" disabled={!!busy||(!brief.trim()&&!separate)} onClick={()=>void generate()}>{busy==="generate"?"Génération en cours…":rows.length?"Régénérer le brouillon":"Générer le conducteur complet"}</button>
 {error&&<p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
 {rows.length>0&&<>
 <div className="sticky top-20 z-[1] rounded-lg border bg-slate-50 p-3 text-sm"><b>{rows.length} séquences · {elapsed(total)} / {elapsed(target)}</b><p className={total===target?"text-green-700":"text-red-700"}>{total===target?"Durée équilibrée":total>target?"Dépassement : "+elapsed(total-target):"Temps restant : "+elapsed(target-total)}</p><p>{pending?pending+" séquence(s) à affecter":"Affectations complètes"}</p><small>Modèle : {model}</small></div>
 {directoryError&&<p role="alert" className="text-sm text-red-700">{directoryError} <button type="button" className={button} onClick={()=>setRetry(n=>n+1)}>Réessayer</button></p>}
 <fieldset disabled={!!busy} className="space-y-3">
 {rows.map((r,i)=>{const begin=offset;offset+=r.seconds;const fields=sequenceFields(r.kind);return <article key={i} className="space-y-2 rounded-xl border p-3">{r.blockTitle&&rows[i-1]?.blockId!==r.blockId&&<h3 className="font-bold text-blue-800">{r.blockTitle}</h3>}
 <div className="flex items-center justify-between gap-2"><b className="text-sm text-navy">{i+1} · {at(start,begin)} – {at(start,offset)}</b><div className="flex gap-1"><button type="button" aria-label="Monter" className={button} disabled={!i} onClick={()=>move(i,-1)}>↑</button><button type="button" aria-label="Descendre" className={button} disabled={i===rows.length-1} onClick={()=>move(i,1)}>↓</button><button type="button" aria-label="Retirer" className={button} onClick={()=>setRows(old=>old.filter((_,n)=>n!==i))}>×</button></div></div>
 <select aria-label={"Type de séquence "+(i+1)} className={field} value={r.kind} onChange={e=>{const k=e.target.value;if(isKind(k))update(i,{kind:k,responsibleMemberId:requiresResponsible(k)?r.responsibleMemberId:undefined,speakerIds:k==="Débat"?r.speakerIds:[]})}}>{kinds.map(([k])=><option key={k}>{k}</option>)}</select>
 <input aria-label={fields.titleLabel} className={field} maxLength={158} value={r.title} onChange={e=>update(i,{title:e.target.value})}/>
 <label className="block text-xs font-semibold">Durée (min : sec)<span className="flex items-center gap-2"><input aria-label="Minutes" className={field} type="number" min={0} max={1440} value={Math.floor(r.seconds/60)} onChange={e=>update(i,{seconds:Math.max(0,Math.floor(Number(e.target.value)))*60+r.seconds%60})}/>:<input aria-label="Secondes" className={field} type="number" min={0} max={59} value={r.seconds%60} onChange={e=>update(i,{seconds:Math.floor(r.seconds/60)*60+Math.min(59,Math.max(0,Math.floor(Number(e.target.value))))})}/></span></label>
 {requiresResponsible(r.kind)&&<label className="block text-sm font-semibold">JRI responsable *<select className={field} disabled={directoryLoading} value={r.responsibleMemberId??""} onChange={e=>update(i,{responsibleMemberId:e.target.value||undefined})}><option value="">{directoryLoading?"Chargement…":"Sélectionner le responsable"}</option>{staff.map(p=><option key={p.id} value={p.id}>{p.nom} · {p.matricule}</option>)}</select></label>}
 {r.kind==="Débat"&&<div className="space-y-1"><label className="block text-sm font-semibold">Intervenants * · {(r.speakerIds??[]).length}/4<select className={field} disabled={directoryLoading||(r.speakerIds??[]).length>=4} value="" onChange={e=>{const id=e.target.value;if(id&&!(r.speakerIds??[]).includes(id))update(i,{speakerIds:[...(r.speakerIds??[]),id]})}}><option value="">Ajouter un intervenant (2 minimum)</option>{speakers.map(p=><option key={p.id} value={p.id} disabled={(r.speakerIds??[]).includes(p.id)}>{p.name}{p.occupation?" · "+p.occupation:""}</option>)}</select></label>{(r.speakerIds??[]).map(id=><button key={id} type="button" className={button} onClick={()=>update(i,{speakerIds:(r.speakerIds??[]).filter(x=>x!==id)})}>{speakers.find(p=>p.id===id)?.name??"Intervenant"} ×</button>)}</div>}
 {(fields.summaryLabel||fields.scriptLabel)&&<details><summary className="cursor-pointer text-sm font-semibold text-blue-700">Résumé et texte antenne</summary>{fields.summaryLabel&&<label className="block text-xs">{fields.summaryLabel}<textarea className={field} rows={2} maxLength={1000} value={r.summary} onChange={e=>update(i,{summary:e.target.value})}/></label>}{fields.scriptLabel&&<label className="block text-xs">{fields.scriptLabel}<textarea className={field} rows={3} maxLength={12000} value={r.script} onChange={e=>update(i,{script:e.target.value})}/></label>}</details>}
 </article>})}
 <button type="button" className={button} disabled={rows.length>=100} onClick={()=>setRows(old=>[...old,line("Reportage")])}>+ Ajouter une séquence</button>
 </fieldset>
 <footer className="sticky bottom-0 border-t bg-white py-3"><button type="button" disabled={!ready||!!busy} className="w-full rounded-lg bg-blue-700 px-4 py-3 font-bold text-white disabled:opacity-50" onClick={()=>void apply()}>{busy==="apply"?"Enregistrement…":separate?"Créer une variante IA":"Enregistrer les "+rows.length+" séquences"}</button><small className="block text-center text-slate-600">Enregistrement en brouillon, jamais de diffusion automatique.</small></footer>
 </>}
 </section></SequenceDialog>
}
