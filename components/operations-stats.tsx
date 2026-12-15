"use client";
import Link from "next/link";
import { useCallback,useEffect,useMemo,useState } from "react";
import { authenticatedRequest } from "@/lib/api-client";
import { workDay } from "@/lib/newsroom";
import { groupOperations, reporterRows, isReport, reportTitle, isReporter, responsibleId, type OperationsData } from "@/lib/operations-stats";
import { readKind } from "@/lib/rundown";
import { GUEST_STAGES, SUBJECT_WORKFLOW } from "@/lib/production";

const box="rounded-xl border border-slate-200 bg-white p-5 shadow-sm";
const input="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-navy";
const time=(v:string|null)=>v?new Intl.DateTimeFormat("fr-FR",{timeZone:"Africa/Libreville",dateStyle:"short",timeStyle:"short"}).format(new Date(v)):"—";
function Metric({label,value}:{label:string;value:string|number}){
  return <div className={box}><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p><p className="mt-2 text-3xl font-black tabular-nums text-navy">{value}</p></div>;
}
export function OperationsStats({mode,showId,initialFrom,initialTo}:{mode:"shows"|"reporters";showId?:string;initialFrom?:string;initialTo?:string}){
  const [from,setFrom]=useState(()=>initialFrom||new Date(Date.parse(workDay()+"T12:00:00Z")-29*86400000).toISOString().slice(0,10));
  const [to,setTo]=useState(()=>initialTo||initialFrom||workDay());
  const [data,setData]=useState<OperationsData|null>(null);
  const [error,setError]=useState("");
  const [loading,setLoading]=useState(true);
  const [search,setSearch]=useState("");
  const load=useCallback(async(signal?:AbortSignal)=>{
    setLoading(true);setError("");setData(null);
    try{
      const result=await authenticatedRequest("/api/production/statistiques?"+new URLSearchParams({from,to}),{signal});
      if(!signal?.aborted)setData(result as OperationsData);
    }catch(e){if(!signal?.aborted)setError(e instanceof Error?e.message:"Impossible de charger les statistiques.");}
    finally{if(!signal?.aborted)setLoading(false);}
  },[from,to]);
  useEffect(()=>{const c=new AbortController();void load(c.signal);return()=>c.abort();},[load]);
  const groups=useMemo(()=>data?groupOperations(data):[],[data]);
  const reporters=useMemo(()=>data?reporterRows(data):[],[data]);
  const staffReporters=(data?.personnel??[]).filter(p=>[p.role,...p.fonctions_metier].some(r=>r==="journaliste"||r==="correspondant"));
  const show=groups.find(s=>s.id===showId);
  const names=new Map((data?.reporters??[]).map(p=>[p.id,p.nom]));
  const editions=new Map((data?.editions??[]).map(e=>[e.id,e.name]));
  const filtered=search.toLocaleLowerCase("fr").trim();
  const query=new URLSearchParams({from,to});
  return <section className="min-w-0 space-y-6 p-5 sm:p-8">
    <header className="rounded-2xl bg-navy p-6 text-white"><p className="text-xs uppercase tracking-widest text-blue-200">TV+ Afrique · Pilotage opérationnel</p><h1 className="mt-2 text-3xl font-bold">{mode==="reporters"?"Statistiques des journalistes":showId?show?.name??"Fiche émission":"Répertoire des émissions"}</h1><p className="mt-2 text-sm text-blue-100">Données réelles des conducteurs, signatures, reportages et invitations.</p>{showId&&show&&<Link className="mt-4 inline-flex rounded-lg bg-white px-4 py-3 font-bold text-blue-900" href={"/production/conducteurs?prepare="+encodeURIComponent(show.name)}>Préparer un conducteur avec l’IA</Link>}</header>
    <div className="flex flex-wrap items-end gap-3">
      <label className="grid gap-1 text-xs font-semibold text-slate-600">Du<input className={input} type="date" value={from} max={to} onChange={e=>setFrom(e.target.value)}/></label>
      <label className="grid gap-1 text-xs font-semibold text-slate-600">Au<input className={input} type="date" value={to} min={from} onChange={e=>setTo(e.target.value)}/></label>
      <button className="rounded-lg bg-navy px-4 py-2 text-sm font-semibold text-white" onClick={()=>void load()} disabled={loading}>Actualiser</button>
      <Link className={input} href={mode==="reporters"?"/production/emissions":"/rapports/journalistes"}>{mode==="reporters"?"Émissions":"Journalistes"}</Link>
      {showId&&<Link className={input} href="/production/emissions">Toutes les émissions</Link>}
    </div>
    {loading&&<p role="status">Chargement des données…</p>}
    {error&&<p role="alert" className="rounded-lg bg-red-50 p-4 text-red-800">{error}</p>}
    {data&&<>
      {mode==="reporters"?<>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Metric label="Journalistes / correspondants actifs" value={data.personnel?staffReporters.length:data.reporters.filter(isReporter).length}/>
          <Metric label="Reportages dans les conducteurs" value={data.sequences.filter(isReport).length}/>
          <Metric label="Reportages affectés" value={data.sequences.filter(s=>isReport(s)&&responsibleId(s)).length}/>
          <Metric label="Reportages diffusés" value={data.sequences.filter(s=>isReport(s)&&s.workflow_state==="diffuse").length}/>
        </div>
        {data.workUnavailable&&<p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Le suivi des étapes de rédaction est indisponible. Les durées de production ne sont pas calculées.</p>}
        <input className={input} aria-label="Rechercher un journaliste" placeholder="Rechercher un journaliste" value={search} onChange={e=>setSearch(e.target.value)}/>
        {data.personnel&&<section className={box}><h2 className="font-bold text-navy">Annuaire des journalistes · historique importé</h2><p className="my-2 text-sm text-slate-500">Les volumes historiques ne sont pas des signatures vérifiées sur la période sélectionnée.</p><div className="grid gap-2 sm:grid-cols-2">{staffReporters.filter(p=>p.nom.toLocaleLowerCase("fr").includes(filtered)).sort((a,b)=>a.nom.localeCompare(b.nom,"fr")).map(p=><div key={p.id} className="rounded-lg border p-3 text-sm"><b>{p.nom}</b><p>{p.sujets_historiques??"—"} sujet(s) historiques</p></div>)}</div></section>}
        <h2 className="font-semibold text-navy">Affectations des journalistes sur la période</h2><div className="space-y-3">{reporters.filter(p=>p.name.toLocaleLowerCase("fr").includes(filtered)).map(p=><details key={p.id} className={box}><summary className="cursor-pointer font-bold text-navy">{p.name} — {p.reports.length} reportage(s) affecté(s) · Temps moyen terrain → prêt à diffuser : {p.average===null?"non mesuré":p.average+" min"}</summary>
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <div><h3 className="font-semibold text-navy">Reportages dans les conducteurs</h3>{p.reports.length===0&&<p className="text-sm text-slate-500">Aucun reportage affecté sur la période.</p>}{p.reports.map(s=><div key={s.id} className="border-b border-slate-100 py-2 text-sm"><p className="font-semibold">{reportTitle(s)}</p><p className="text-slate-500">{editions.get(s.conductor_id)} · {SUBJECT_WORKFLOW.find(x=>x.value===s.workflow_state)?.label??s.workflow_state} · {time(s.broadcast_at)}</p></div>)}</div>
            <div><h3 className="font-semibold text-navy">Suivi de production (registre distinct)</h3>{p.work.length===0&&<p className="text-sm text-slate-500">Aucun suivi horodaté disponible.</p>}{p.work.map(w=><div key={w.id} className="border-b border-slate-100 py-2 text-sm"><p className="font-semibold">{w.title}</p><p className="text-slate-500">{w.work_date} · {w.minutes===null?"Durée non mesurée":w.minutes+" min"}</p></div>)}</div>
          </div></details>)}</div>
      </>:showId?show?<>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Metric label="Conducteurs" value={show.editions.length}/><Metric label="Reportages" value={show.sequences.filter(isReport).length}/><Metric label="Journalistes responsables" value={new Set(show.sequences.filter(isReport).flatMap(s=>{const id=responsibleId(s);return id?[id]:[]})).size}/><Metric label="Invitations enregistrées" value={show.guests.length}/></div>
        <h2 className="text-xl font-bold text-navy">Conducteurs et thématiques</h2>
        {show.editions.length===0&&<p className="text-slate-500">Aucune édition sur cette période.</p>}
        {show.editions.map(e=><details key={e.id} className={box}><summary className="cursor-pointer font-bold text-navy">{e.air_date} · {e.name}</summary><div className="mt-3 space-y-3">{show.sequences.filter(s=>s.conductor_id===e.id).map(s=><div key={s.id} className="border-b border-slate-100 pb-3"><p className="text-xs text-slate-500">{s.block_title?s.block_title+" · ":""}{readKind(s.title,s.subject_type)} · {SUBJECT_WORKFLOW.find(x=>x.value===s.workflow_state)?.label??s.workflow_state}</p><p className="font-semibold text-navy">{reportTitle(s)}</p>{s.angle&&<p className="text-sm text-slate-600">{s.angle}</p>}<p className="text-xs text-slate-500">{s.responsible_name||(s.jri_id?names.get(s.jri_id)??"Responsable non identifié":"Sans responsable renseigné")} · {s.actual_started_at?"Début réel : "+time(s.actual_started_at):"Durée prévue : "+s.duration_seconds+" s"}</p></div>)}</div></details>)}
        <h2 className="text-xl font-bold text-navy">Invitations</h2><p className="text-xs text-slate-500">Historique regroupé par nom d’émission et date ; les anciennes invitations ne sont pas encore reliées à un conducteur précis.</p>
        <div className={box}>{show.guests.length===0&&<p>Aucune invitation sur cette période.</p>}{show.guests.map(g=><div key={g.id} className="flex flex-wrap justify-between gap-2 border-b border-slate-100 py-2 text-sm"><span>{g.name} · {g.air_date}</span><span className="font-semibold text-navy">{GUEST_STAGES.find(x=>x.value===g.stage)?.label??g.stage}</span></div>)}</div>
      </>:<p className={box}>Émission introuvable dans le catalogue ou sur cette période.</p>:<>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Metric label="Éditions sur la période" value={data.editions.length}/><Metric label="Reportages" value={data.sequences.filter(isReport).length}/><Metric label="Journalistes responsables" value={new Set(data.sequences.filter(isReport).flatMap(s=>{const id=responsibleId(s);return id?[id]:[]})).size}/><Metric label="Invitations" value={data.guests.length}/></div>
        <input className={input} aria-label="Rechercher une émission" placeholder="Rechercher une émission" value={search} onChange={e=>setSearch(e.target.value)}/>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{groups.filter(s=>s.name.toLocaleLowerCase("fr").includes(filtered)).map(s=><Link key={s.id} href={"/production/emissions/"+encodeURIComponent(s.id)+"?"+query} className={box+" block hover:border-blue-400"}><h2 className="text-xl font-bold text-navy">{s.name}</h2><p className="mt-3 text-sm text-slate-600">{s.editions.length} conducteurs · {s.sequences.filter(isReport).length} reportages · {s.guests.length} invitations</p><p className="mt-3 text-sm font-semibold text-blue-700">Ouvrir la fiche</p></Link>)}</div>
      </>}
    </>}
  </section>;
}
