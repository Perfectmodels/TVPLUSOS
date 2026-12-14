"use client";
import { useState } from "react";
import { authenticatedRequest } from "@/lib/api-client";
type Person={id:string;nom:string;attendance:string};
type Proposal={id:string;title:string;proposal_angle:string;proposal_examples:string;proposed_by:string;proposed_at:string;decision_status:"a_arbitrer"|"validee"|"idee";decision_at:string|null;stage:string;version:number};
const field="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm";
const btn="rounded-lg bg-navy px-3 py-2 text-xs font-semibold text-white disabled:opacity-50";
const stamp=(s:string)=>new Intl.DateTimeFormat("fr-FR",{timeZone:"Africa/Libreville",dateStyle:"short",timeStyle:"short"}).format(new Date(s));
export function ConferenceProposals({id,status,participants,manager,userId}:{id:string;status:string;participants:Person[];manager:boolean;userId:string|null}){
 const [rows,setRows]=useState<Proposal[]>([]),[loaded,setLoaded]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const [form,setForm]=useState({journalistId:"",title:"",angle:"",examples:""});
 const path="/api/editorial/conferences/"+encodeURIComponent(id)+"/propositions";
 const present=participants.filter(p=>p.attendance==="present"&&(manager||p.id===userId));
 const canPropose=["ouverte","en_cours"].includes(status)&&present.length>0;
 const load=async()=>{setBusy(true);setError("");try{const res=await authenticatedRequest(path) as {proposals:Proposal[]};setRows(res.proposals);setLoaded(true);}catch(e){setError(e instanceof Error?e.message:"Chargement impossible.");}finally{setBusy(false);}};
 const save=async(method:string,body:object)=>{
   setBusy(true);setError("");
   try{const result=await authenticatedRequest(path,{method,body:JSON.stringify(body)}) as {proposal:Proposal};
   const p=result.proposal;setRows(old=>old.some(r=>r.id===p.id)?old.map(r=>r.id===p.id?p:r):[...old,p]);
   if(method==="POST")setForm(old=>({...old,title:"",angle:"",examples:""}));
   }catch(e){setError(e instanceof Error?e.message:"Enregistrement impossible.");}finally{setBusy(false);}
 };
 return <details className="mt-4 rounded-xl border border-slate-200 p-4" onToggle={e=>{if(e.currentTarget.open&&!loaded&&!busy)void load();}}>
  <summary className="cursor-pointer font-bold text-navy">Conducteur de conférence · Propositions et arbitrage</summary>
  <div className="mt-4 space-y-4">
   {error&&<p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
   <button type="button" className={btn} disabled={busy} onClick={()=>void load()}>Actualiser</button>
   {loaded&&<div className="grid grid-cols-3 gap-2">{[["À arbitrer","a_arbitrer"],["Validées","validee"],["Idées conservées","idee"]].map(([label,key])=><div key={key} className="rounded-lg bg-slate-50 p-3"><p className="text-xs text-slate-500">{label}</p><p className="text-xl font-bold text-navy">{rows.filter(r=>r.decision_status===key).length}</p></div>)}</div>}
   {canPropose&&<form className="grid gap-2 sm:grid-cols-2" onSubmit={e=>{e.preventDefault();void save("POST",{...form,journalistId:manager?form.journalistId:userId});}}>
     {manager&&<label className="text-sm">Journaliste présent<select className={field} required value={form.journalistId} onChange={e=>setForm({...form,journalistId:e.target.value})}><option value="">Sélectionner</option>{present.map(p=><option key={p.id} value={p.id}>{p.nom}</option>)}</select></label>}
     <label className="text-sm">Titre<input className={field} required maxLength={200} value={form.title} onChange={e=>setForm({...form,title:e.target.value})}/></label>
     <label className="text-sm">Angle<textarea className={field} maxLength={2000} value={form.angle} onChange={e=>setForm({...form,angle:e.target.value})}/></label>
     <label className="text-sm">Exemples / éléments à vérifier<textarea className={field} maxLength={4000} value={form.examples} onChange={e=>setForm({...form,examples:e.target.value})}/></label>
     <button className={btn} disabled={busy||!loaded}>Enregistrer la proposition</button>
   </form>}
   {loaded&&rows.length===0&&<p className="text-sm text-slate-500">Aucune proposition enregistrée.</p>}
   {[...new Set(rows.map(r=>r.proposed_by))].map(person=><section key={person} className="space-y-2"><h4 className="font-bold text-navy">{participants.find(p=>p.id===person)?.nom??"Journaliste"} · {rows.filter(r=>r.proposed_by===person).length} proposition(s)</h4>{rows.filter(r=>r.proposed_by===person).map(r=><article key={r.id} className="rounded-lg border border-slate-200 p-3 text-sm">
     <p className="font-semibold">{r.title}</p><p className="text-xs text-slate-500">{stamp(r.proposed_at)} · {r.decision_status==="idee"?"Idée conservée":r.decision_status==="validee"?"Validée":"À arbitrer"}{r.decision_at?" · "+stamp(r.decision_at):""}</p>
     {r.proposal_angle&&<p>Angle : {r.proposal_angle}</p>}{r.proposal_examples&&<p>Exemples : {r.proposal_examples}</p>}
     {manager&&r.stage==="propose"&&["ouverte","en_cours","cloturee"].includes(status)&&<div className="mt-2 flex flex-wrap gap-2"><button className={btn} disabled={busy} onClick={()=>void save("PATCH",{id:r.id,version:r.version,action:"validate"})}>Valider et affecter</button>{r.decision_status!=="idee"?<button className="rounded-lg border border-slate-300 px-3 py-2 text-xs" disabled={busy} onClick={()=>void save("PATCH",{id:r.id,version:r.version,action:"idea"})}>Conserver comme idée</button>:<button className="rounded-lg border border-slate-300 px-3 py-2 text-xs" disabled={busy} onClick={()=>void save("PATCH",{id:r.id,version:r.version,action:"reopen"})}>Réexaminer</button>}</div>}
   </article>)}</section>)}
  </div>
 </details>;
}
