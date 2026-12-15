"use client";
import {useEffect,useState} from "react";
import Link from "next/link";
import {authenticatedRequest} from "@/lib/api-client";
import type {Kind} from "@/lib/rundown";
type Staff={id:string;nom:string;matricule:string};
type Speaker={id:string;name:string;occupation:string};
type Directory={journalists:Staff[];speakers:Speaker[]};
export function AssignmentPicker({kind,staffId,speakerIds,onStaff,onSpeakers,eager=false}:{kind:Kind;staffId:string;speakerIds:string[];onStaff:(id:string)=>void;onSpeakers:(ids:string[])=>void;eager?:boolean}){
 const [data,setData]=useState<Directory|null>(null),[loading,setLoading]=useState(false),[error,setError]=useState(""),[open,setOpen]=useState(eager),[q,setQ]=useState(""),[retry,setRetry]=useState(0);
 useEffect(()=>{if(!open)return;const stop=new AbortController();setLoading(true);setError("");void authenticatedRequest("/api/production/sequence-directory",{signal:stop.signal}).then(r=>{if(!stop.signal.aborted)setData(r as Directory)}).catch(e=>{if(!stop.signal.aborted)setError(e instanceof Error?e.message:"Répertoire indisponible.")}).finally(()=>{if(!stop.signal.aborted)setLoading(false)});return()=>stop.abort()},[open,retry]);
 if(kind!=="Reportage"&&kind!=="Débat")return null;
 const selected=kind==="Reportage"?Boolean(staffId):speakerIds.length>=2&&speakerIds.length<=4;
 const field="w-full rounded-lg border border-slate-300 bg-white p-2.5 text-sm text-navy";
 return <section className="space-y-3 rounded-xl border border-blue-200 bg-blue-50/60 p-4 md:col-span-2 xl:col-span-3">
 <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold text-navy">{kind==="Reportage"?"Journaliste responsable *":"Réservation des intervenants *"}</h3><span className={selected?"rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800":"rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800"}>{kind==="Reportage"?(selected?"Responsable sélectionné":"Obligatoire"):(speakerIds.length+" / 4 · minimum 2")}</span></div>
 <p className="text-xs text-slate-600">{kind==="Reportage"?"Choisissez un journaliste ou correspondant actif de l’annuaire du personnel.":"Sélectionnez 2 à 4 intervenants. L’enregistrement crée leur parcours invité dans cette édition ; les invitations restent à transmettre."}</p>
 {!open?<button type="button" className="aos-chip" onClick={()=>setOpen(true)}>Choisir dans le répertoire</button>:loading?<p role="status" className="text-sm">Chargement du répertoire…</p>:error?<p role="alert" className="text-sm text-red-700">{error} <button type="button" className="aos-chip" onClick={()=>setRetry(n=>n+1)}>Réessayer</button></p>:data&&<>
 <input className={field} type="search" aria-label={kind==="Reportage"?"Rechercher un journaliste":"Rechercher un intervenant"} placeholder={kind==="Reportage"?"Nom ou matricule…":"Nom ou fonction…"} value={q} onChange={e=>setQ(e.target.value)}/>
 {kind==="Reportage"?<><select required aria-label="Journaliste responsable" className={field} value={staffId} onChange={e=>onStaff(e.target.value)}><option value="">Sélectionner le responsable</option>{staffId&&!data.journalists.some(p=>p.id===staffId)&&<option value={staffId}>Fiche inactive ou indisponible · à remplacer</option>}{data.journalists.filter(p=>p.id===staffId||(p.nom+" "+p.matricule).toLocaleLowerCase("fr").includes(q.toLocaleLowerCase("fr"))).map(p=><option key={p.id} value={p.id}>{p.nom} · {p.matricule}</option>)}</select>{!data.journalists.length&&<p className="text-sm">Aucun journaliste actif. Vérifiez la gestion du personnel.</p>}</>:<>
 <select aria-label="Réserver un intervenant" className={field} value="" disabled={speakerIds.length>=4} onChange={e=>{if(e.target.value&&!speakerIds.includes(e.target.value))onSpeakers([...speakerIds,e.target.value])}}><option value="">Ajouter un intervenant · {data.speakers.length} fiches</option>{data.speakers.filter(p=>(p.name+" "+p.occupation).toLocaleLowerCase("fr").includes(q.toLocaleLowerCase("fr"))).map(p=><option key={p.id} value={p.id} disabled={speakerIds.includes(p.id)}>{p.name}{p.occupation?" · "+p.occupation:""}</option>)}</select>
 <div className="grid gap-2 sm:grid-cols-2">{speakerIds.map((id,i)=>{const p=data.speakers.find(s=>s.id===id);return <div key={id} className="flex items-center gap-2 rounded-lg border bg-white p-3"><span className="rounded-full bg-blue-100 p-2 text-xs font-bold text-blue-800">{i+1}</span><div className="min-w-0 flex-1"><b className="block text-sm">{p?.name??"Intervenant indisponible"}</b><small className="text-slate-500">{p?.occupation}</small></div><button type="button" aria-label={"Retirer "+(p?.name??"l’intervenant")} className="aos-chip" onClick={()=>onSpeakers(speakerIds.filter(x=>x!==id))}>×</button></div>})}</div>
 <p className="text-xs text-slate-500">Retirer un intervenant de cette séquence ne supprime pas son parcours existant dans l’émission. Gérez les invitations depuis <Link className="font-bold text-blue-700 underline" href="/production/invites" target="_blank">Invités et intervenants</Link>.</p>
 </>}
 </>}
 </section>
}
