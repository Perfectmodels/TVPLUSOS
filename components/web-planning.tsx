"use client";
import {useEffect,useState,useMemo,useCallback,useRef} from "react";
import Link from "next/link";
import {authenticatedRequest} from "@/lib/api-client";
import {webPlanningPdf} from "@/lib/web-planning-pdf";
import {WEB_SLOTS,CHANNELS,RECEIPTS,DIFFUSIONS,localDate,entryFor,blankChannel,channelsFor,slotStatus,stats,reportIssues,validDate,canEditWebEntry,type Plan,type Report,type Entry,type Channel,type Receipt,type Diffusion,type Slot,type Entries} from "@/lib/web-planning";
import css from "./web-planning.module.css";
const statuses=["Tous","En attente","Reçu","Publié","Partiel","Bloqué","Non applicable"];
const color=(s:string)=>s==="Publié"?"green":s==="Bloqué"?"red":s==="Partiel"||s==="Reçu"?"amber":"gray";
const formatted=(s:string)=>new Date(s+"T12:00:00+01:00").toLocaleDateString("fr-FR",{weekday:"long",day:"numeric",month:"long",year:"numeric",timeZone:"Africa/Libreville"});
const timestamp=(s:string)=>new Date(s).toLocaleString("fr-FR",{timeZone:"Africa/Libreville",dateStyle:"short",timeStyle:"short"});
function download(date:string,entries:Entries,observations:string,slots:Slot[],signature:string,version:string){
 const blob=new Blob([webPlanningPdf(date,entries,observations,slots,signature,version).buffer as ArrayBuffer],{type:"application/pdf"});
 const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download=`TVplus_Bilan_Web_${date}.pdf`;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
export function WebPlanning({direction=false}:{direction?:boolean}){
 const [date,setDate]=useState(localDate),[plan,setPlan]=useState<Plan|null>(null),[reports,setReports]=useState<Report[]>([]),[selected,setSelected]=useState(""),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState(""),[dirty,setDirty]=useState(false),[status,setStatus]=useState("Tous"),[owner,setOwner]=useState("Tous"),[query,setQuery]=useState(""),[expanded,setExpanded]=useState<number|null>(null);
 const generation=useRef(0);
 const [supervisor,setSupervisor]=useState(false),[userId,setUserId]=useState(""),[roster,setRoster]=useState<{id:string;nom:string}[]>([]);
 useEffect(()=>{const q=new URLSearchParams(window.location.search).get("date");if(validDate(q))setDate(q)},[]);
 const load=useCallback(async(d:string)=>{
  const id=++generation.current;setLoading(true);setError("");setNotice("");setPlan(null);setReports([]);setDirty(false);setExpanded(null);
  try{const data=await authenticatedRequest(`/api/web-planning?date=${encodeURIComponent(d)}${direction?"&view=direction":""}`,{feedback:false}) as {plan?:Plan;reports:Report[];supervisor?:boolean;userId?:string;roster?:{id:string;nom:string}[]};if(id!==generation.current)return;setSupervisor(!!data.supervisor);setUserId(data.userId??"");setRoster(data.roster??[]);setPlan(data.plan??null);setReports(data.reports??[]);setSelected(data.reports?.[0]?.id??"")}
  catch(e){if(id===generation.current)setError(e instanceof Error?e.message:"Impossible de charger le planning.")}
  finally{if(id===generation.current)setLoading(false)}
 },[direction]);
 useEffect(()=>{void load(date);return()=>{generation.current++}},[date,load]);
 useEffect(()=>{const before=(e:BeforeUnloadEvent)=>{if(dirty){e.preventDefault();e.returnValue=""}};window.addEventListener("beforeunload",before);return()=>window.removeEventListener("beforeunload",before)},[dirty]);
 const report=reports.find(r=>r.id===selected)??reports[0];
 const source=direction?report:plan; const slots=direction?(report?.slots??WEB_SLOTS):WEB_SLOTS;const entries=useMemo(()=>source?.entries??{},[source]);
 const k=stats(entries,slots);
 const owners=useMemo(()=>Array.from(new Set(slots.map(s=>entryFor(entries,s).owner))).sort(),[slots,entries]);
 const visible=slots.filter(s=>{const e=entryFor(entries,s);return (status==="Tous"||slotStatus(s,e)===status)&&(owner==="Tous"||e.owner===owner)&&(!query||[s.title,e.content,e.note,s.time,...channelsFor(s,e).map(c=>CHANNELS[c])].join(" ").toLowerCase().includes(query.toLowerCase()))});
 const edit=(slot:Slot,change:Partial<Entry>)=>{if(!plan)return;setPlan({...plan,entries:{...plan.entries,[slot.id]:{...entryFor(plan.entries,slot),...change}}});setDirty(true);setNotice("")};
 const setChannel=(s:Slot,c:Channel,change:Partial<ReturnType<typeof blankChannel>>)=>{const e=entryFor(entries,s);const channels={...e.channels,[c]:{...(e.channels[c]??blankChannel()),...change,...(change.status==="publie"?{publishedAt:new Date().toISOString()}:change.status?{publishedAt:undefined}:{})}};edit(s,{channels,...(change.status==="publie"?{receipt:"recu" as const}:{})})};
 const changeDate=(value:string)=>{if(!validDate(value)||busy||value===date)return;if(dirty&&!window.confirm("Des modifications ne sont pas enregistrées. Changer de journée ?"))return;setDate(value);setStatus("Tous");setOwner("Tous")};
 const save=async()=>{
  if(!plan)return;setBusy(true);setError("");setNotice("");
  try{const result=await authenticatedRequest("/api/web-planning",{method:"PUT",body:JSON.stringify(plan)}) as {plan:Plan};setPlan(result.plan);setDirty(false);setNotice("Fiche enregistrée.")}
  catch(e){setError(e instanceof Error?e.message:"Enregistrement impossible.")}
  finally{setBusy(false)}
 };
 const send=async()=>{
  if(!plan||dirty||plan.revision<1)return;
  const missing=reportIssues(plan.entries);if(missing.length){setError("Précisez les observations pour les lignes "+missing.join(", ")+".");return}
  if(!window.confirm(`Transmettre à la Direction le bilan du ${formatted(date)} (version ${plan.revision}) ? Les prochaines corrections pourront être transmises dans une nouvelle version.`))return;
  setBusy(true);setError("");setNotice("");
  try{const result=await authenticatedRequest("/api/web-planning",{method:"POST",body:JSON.stringify({date,revision:plan.revision})}) as {report:Report;notificationSent:boolean};setReports(prev=>[result.report,...prev]);setSelected(result.report.id);setNotice(result.notificationSent?"Bilan transmis à la Direction dans TV+ AOS.":"Bilan accessible à la Direction ; la notification n’a pas pu être envoyée.")}
  catch(e){setError(e instanceof Error?e.message:"Transmission impossible.")}
  finally{setBusy(false)}
 };
 const latest=reports[0];const alreadySent=!!plan&&latest?.revision===plan.revision;
 const exportPdf=()=>{if(source)download(date,entries,source.observations,slots,direction?report?.submitted_by_name??"Service Web":plan?.updated_by_name??"Non vérifié",direction?("Transmis le "+timestamp(report!.submitted_at)):dirty?"Brouillon non enregistré":alreadySent?"Bilan transmis":"Fiche de travail")};
 return <section className={css.root}>
  <header className={css.hero}><div><span className={css.kicker}>TV+ AOS · {direction?"Direction":"Service Web"}</span><h1>{direction?"Bilans du service Web":"Planning quotidien de l’équipe Web"}</h1><p>{direction?"Consultez les fiches transmises, les difficultés et les résultats.":"Suivez les supports reçus, les publications réelles par canal et les difficultés rencontrées."}</p></div><div className={css.date}><label htmlFor="web-date">Journée · Libreville</label><input id="web-date" type="date" value={date} onChange={e=>changeDate(e.target.value)} disabled={busy}/></div></header>
  <div className={css.toolbar}><div><strong>{formatted(date)}</strong><small>{loading?"Chargement…":direction?report?`Transmis par ${report.submitted_by_name} · ${timestamp(report.submitted_at)}`:"Aucun bilan transmis":dirty?"Modifications non enregistrées":plan?.updated_at?`Vérifié par ${plan.updated_by_name??"Service Web"} · ${timestamp(plan.updated_at)}`:"Nouvelle fiche quotidienne"}</small></div>
   <div className={css.actions}><button type="button" disabled={loading||busy} onClick={()=>{if(!dirty||window.confirm("Abandonner les modifications non enregistrées ?"))void load(date)}}>Actualiser</button>{source&&(direction||supervisor)&&<button type="button" disabled={busy} onClick={exportPdf}>Exporter PDF</button>}{!direction&&<><button className={css.primary} disabled={busy||loading||!plan||(!dirty&&plan.revision>0)} type="button" onClick={()=>void save()}>Enregistrer</button>{supervisor&&<button className={css.send} disabled={loading||busy||dirty||!plan?.revision||alreadySent} type="button" onClick={()=>void send()}>{alreadySent?"Bilan transmis":"Transmettre à la Direction"}</button>}</>}</div>
  </div>
  {error&&<p role="alert" className={css.error}>{error}</p>}{notice&&<p role="status" className={css.notice}>{notice}</p>}
  {loading?<p className={css.empty} role="status">Chargement de la fiche…</p>:!source?<p className={css.empty}>{direction?"Aucun bilan n’a encore été transmis pour cette date.":"Le planning ne peut pas être chargé. Actualisez pour réessayer."}</p>:<>
  {reports.length>0&&<div className={css.reportBar}>{direction?<label>Version transmise <select value={report?.id} onChange={e=>setSelected(e.target.value)}>{reports.map(r=><option value={r.id} key={r.id}>V{r.revision} · {timestamp(r.submitted_at)}</option>)}</select></label>:<span>Dernier bilan transmis · V{latest.revision} · {timestamp(latest.submitted_at)}{!alreadySent?" · Une nouvelle version peut être transmise.":""}</span>}</div>}
  <div className={css.metrics}>{[["Prévus",k.total],["Reçus",k.received],["Diffusés intégralement",k.complete],["Partiels",k.partial],["Non reçus",k.missing],["Restants",k.remaining]].map(([label,n])=><div key={label}><small>{label}</small><strong>{n}</strong></div>)}</div>
  <div className={css.progress}><div><strong>Taux de réalisation {k.rate}%</strong><span>{k.complete}/{k.applicable} créneaux applicables · {k.excluded} non applicables</span></div><progress value={k.complete} max={k.applicable||1}/><div className={css.platforms}>{k.channels.filter(c=>c.planned>0).map(c=><span key={c.label}>{c.label} <b>{c.published}/{c.planned}</b></span>)}</div></div>
  {!direction&&!supervisor&&<p className={css.helper}>Vous pouvez renseigner uniquement les créneaux que le chef Web vous a affectés.</p>}<div className={css.filter}><label>Rechercher<input type="search" placeholder="Article, émission, horaire…" value={query} onChange={e=>setQuery(e.target.value)}/></label><label>État<select value={status} onChange={e=>setStatus(e.target.value)}>{statuses.map(s=><option key={s}>{s}</option>)}</select></label><label>Responsable<select value={owner} onChange={e=>setOwner(e.target.value)}><option>Tous</option>{owners.map(o=><option key={o}>{o}</option>)}</select></label><small>{visible.length} créneaux</small></div>
  <div className={css.list}><div className={css.columns}><span>Heure</span><span>Objet / contenu</span><span>Responsable</span><span>Canaux</span><span>État</span></div>
  {visible.map(s=>{const e=entryFor(entries,s);const state=slotStatus(s,e);const open=expanded===s.id;const readOnly=direction||!canEditWebEntry(s,entries,userId,supervisor);return <article className={css.row} key={s.id} data-client={s.client}>
   <button type="button" className={css.rowHead} aria-expanded={open} aria-controls={"slot-"+s.id} onClick={()=>setExpanded(open?null:s.id)}>
    <span className={css.hour}>{s.time}<small>#{s.id}</small></span>
    <span className={css.title}><b>{s.title}</b>{e.content&&<small>{e.content}</small>}{s.client&&<small>Contenu client</small>}{e.note&&<small className={css.note}>Observation renseignée</small>}</span>
    <span className={css.owner}>{e.owner}</span><span className={css.chips}>{channelsFor(s,e).map(c=><span key={c} data-tone={e.channels[c]?.status==="publie"?"green":e.channels[c]?.status==="non_diffuse"?"red":"gray"}>{CHANNELS[c]}</span>)}</span>
    <span className={css.status} data-tone={color(state)}>{state} <span aria-hidden="true">{open?"▴":"▾"}</span></span>
   </button>
   {open&&<div id={"slot-"+s.id} className={css.details}>
    {readOnly?<div><p><strong>Réception :</strong> {RECEIPTS[e.receipt]}</p><p>{e.content||"Aucun contenu précisé."}</p><p>{e.note||"Aucune observation générale pour ce créneau."}</p></div>:<div className={css.fields}>
     <label>Titre ou contenu reçu<input value={e.content} maxLength={300} disabled={busy} onChange={ev=>edit(s,{content:ev.target.value})} placeholder="Préciser le sujet, le support…"/></label>
     {supervisor?<label>Collaborateur affecté<select value={e.ownerId??""} disabled={busy} onChange={ev=>{const person=roster.find(r=>r.id===ev.target.value);edit(s,person?{owner:person.nom,ownerId:person.id}:{owner:s.owner,ownerId:undefined})}}><option value="">Non affecté · {s.owner}</option>{roster.map(r=><option value={r.id} key={r.id}>{r.nom}</option>)}</select></label>:<p>Responsable · {e.owner}</p>}
     <label>Réception du support<select value={e.receipt} disabled={busy} onChange={ev=>{const receipt=ev.target.value as Receipt;const channels=receipt==="recu"?e.channels:Object.fromEntries(channelsFor(s,e).map(c=>[c,{...(e.channels[c]??blankChannel()),status:e.channels[c]?.status==="publie"?"a_faire":e.channels[c]?.status??"a_faire"}]));edit(s,{receipt,channels})}}>{Object.entries(RECEIPTS).map(([v,l])=><option value={v} key={v}>{l}</option>)}</select></label>
     <label className={css.wide}>Observations / difficultés<textarea rows={2} maxLength={1600} value={e.note} disabled={busy} onChange={ev=>edit(s,{note:ev.target.value})} placeholder="Support non remis, absence de micro, difficulté technique, demande direction…"/></label>
    </div>}
    {!readOnly&&<label className={css.addChannel}>Ajouter un canal de diffusion<select disabled={busy} value="" onChange={ev=>{const c=ev.target.value as Channel;if(c)setChannel(s,c,{status:"a_faire"})}}><option value="">Choisir un canal supplémentaire…</option>{Object.entries(CHANNELS).filter(([c])=>!channelsFor(s,e).includes(c as Channel)).map(([c,l])=><option key={c} value={c}>{l}</option>)}</select></label>}
    <div className={css.channelList}>{channelsFor(s,e).map(c=>{const v=e.channels[c]??blankChannel();return <div key={c} className={css.channel}><strong>{CHANNELS[c]}</strong>{readOnly?<><p>{DIFFUSIONS[v.status]}{v.publishedAt?" · Consigné le "+timestamp(v.publishedAt):""}</p>{v.url&&<a href={v.url} rel="noreferrer" target="_blank">Voir la publication ↗</a>}{v.note&&<p>{v.note}</p>}</>:<><label>Diffusion<select value={v.status} disabled={busy} onChange={ev=>setChannel(s,c,{status:ev.target.value as Diffusion})}>{Object.entries(DIFFUSIONS).map(([val,l])=><option value={val} key={val}>{l}</option>)}</select></label>{v.publishedAt&&<small>Diffusion consignée le {timestamp(v.publishedAt)}</small>}<label>Lien publié (si disponible)<input type="url" value={v.url} maxLength={2048} disabled={busy} onChange={ev=>setChannel(s,c,{url:ev.target.value})} placeholder="https://…"/></label><label>Motif par canal<input value={v.note} maxLength={600} disabled={busy} onChange={ev=>setChannel(s,c,{note:ev.target.value})} placeholder="Difficulté ou preuve interne (ex. heure du message)…"/></label>{!s.channels.includes(c)&&<button type="button" disabled={busy||v.status!=="a_faire"||!!v.url||!!v.note} onClick={()=>{const channels={...e.channels};delete channels[c];edit(s,{channels})}}>Retirer ce canal</button>}</>}</div>})}</div>
   </div>}
  </article>})}{!visible.length&&<p className={css.empty}>Aucun créneau correspondant aux filtres.</p>}</div>
  <section className={css.observations}><h2>Observations générales à la Direction</h2><p>Faits marquants, difficultés récurrentes et besoins de soutien.</p>{direction||!supervisor?<p className={css.notes}>{source.observations||"Aucune observation."}</p>:<textarea aria-label="Observations générales" value={plan!.observations} rows={5} maxLength={4000} disabled={busy} onChange={e=>{setPlan({...plan!,observations:e.target.value});setDirty(true)}} placeholder="Renseigner les difficultés de la journée et les actions à prévoir…"/>}
    {!direction&&<><p className={css.helper}>Capsules de décembre : Enquête une fois par semaine (Adrama et Manon). Inside+ réalisé par Jean Corneille, à découper en extraits TV et réseaux sociaux. Ces capsules ne sont pas ajoutées aux 45 créneaux quotidiens.</p><div className={css.actions}><button className={css.primary} disabled={busy||(!dirty&&!!plan?.revision)} onClick={()=>void save()}>Enregistrer la fiche</button>{supervisor&&<button className={css.send} disabled={busy||dirty||!plan?.revision||alreadySent} onClick={()=>void send()}>{alreadySent?"Bilan transmis":"Transmettre à la Direction"}</button>}<Link href="/numerique">Calendrier des publications ↗</Link></div></>}</section>
  </>}
 </section>
}
