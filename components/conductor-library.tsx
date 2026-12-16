"use client";

import {confirmAction} from "@/components/action-confirmation";
import {LaunchEditionButton} from "./launch-edition-button";
import {EditionQR} from "./edition-qr";
import Link from "next/link";
import {useEffect,useState,useCallback} from "react";
import {useRouter} from "next/navigation";
import {authenticatedRequest} from "@/lib/api-client";
import {ConductorCreator,type EditionDraft} from "./conductor-creator";
import {findShow} from "@/lib/show-catalog";
import css from "./antenna-studio.module.css";
type Edition={planned_start?:string|null;workflow_state:string;presenter_name:string;show_id:string|null;updated_at:string;id:string;name:string;air_date:string};
const labels:Record<string,string>={brouillon:"Enregistré",en_construction:"Enregistré",modifie:"Enregistré",a_valider:"Enregistré",valide:"Enregistré",transfere_antenne:"Lancé",clos:"Clôturé",archive:"Archivé"};
const hour=(r:Edition)=>r.planned_start?.slice(0,5)||r.name.match(/\d{2}:\d{2}/)?.[0]||"";
export function ConductorLibrary(){
 const router=useRouter();
 const [rows,setRows]=useState<Edition[]>([]),[createOpen,setCreateOpen]=useState(false),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState(""),[query,setQuery]=useState("");
 const [view,setView]=useState("active"),[canDelete,setCanDelete]=useState(false),[notice,setNotice]=useState("");
 const [generation,setGeneration]=useState(0);
 const [period,setPeriod]=useState("all"),[status,setStatus]=useState(""),[limit,setLimit]=useState(12),[started,setStarted]=useState(false);
 const [more,setMore]=useState("");
 function reset(){setPeriod("all");setStatus("");setDay("");setQuery("");setLimit(12);setMore("")}
 const archived=view==="archives",trash=view==="trash";
 function switchView(next:string){reset();setRows([]);setCreateOpen(false);setNotice("");setView(next)}
 const [day,setDay]=useState("");
 const today=new Intl.DateTimeFormat("sv-SE",{timeZone:"Africa/Libreville"}).format(new Date());
 const normalize=(v:string)=>v.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
 const matches=rows.filter(r=>(!status||(status==="saved"?!["clos","archive","transfere_antenne"].includes(r.workflow_state):r.workflow_state===status))&&normalize([r.name,r.presenter_name,r.air_date,r.workflow_state,labels[r.workflow_state],hour(r)].join(" ")).includes(normalize(query.trim())));
 const filtered=matches.filter(r=>(!day||r.air_date===day)&&(period==="all"||(period==="today"?r.air_date===today:period==="future"?r.air_date>today:r.air_date<today)));
 const groups=new Map<string,Edition[]>();
 for(const r of filtered){if(!groups.has(r.air_date))groups.set(r.air_date,[]);groups.get(r.air_date)!.push(r)}
 const dates=Array.from(groups.keys()).sort((a,b)=>a===b?0:a>=today&&b>=today?a.localeCompare(b):b.localeCompare(a));
 const visible=dates.flatMap(d=>groups.get(d)!.sort((a,b)=>(hour(a)||"99").localeCompare(hour(b)||"99"))).slice(0,limit);
 const visibleDates=Array.from(new Set(visible.map(r=>r.air_date)));
 async function act(row:Edition,action:"copy"|"archive"|"restore"|"trash"|"recover",date?:string){
  setNotice("");
  if(action==="trash"&&!await confirmAction("Supprimer le conducteur « "+row.name+" » du "+row.air_date+" ?\nVous pourrez le restaurer avec ses séquences depuis la corbeille."))return;
  if(action==="archive"&&!await confirmAction("Archiver ce conducteur et conserver ses séquences ?"))return;
  setBusy(true);setError("");
  try{
   const res=await authenticatedRequest("/api/production/conductors/"+row.id+"/edition",{method:"POST",body:JSON.stringify({action,date,version:row.updated_at})}) as {conductor:Edition};
   if(action==="copy")open(res.conductor.id);else {setMore("");await load();setNotice(action==="trash"?"Conducteur déplacé dans la corbeille.":action==="archive"?"Conducteur archivé.":"Conducteur restauré.");}
  }catch(e){setError(e instanceof Error?e.message:"Opération impossible.");}finally{setBusy(false);}
 }
 const open=(id:string)=>router.push("/production/conducteurs/"+encodeURIComponent(id));
 const load=useCallback(async()=>{setLoading(true);setError("");try{const data=await authenticatedRequest("/api/production/conductors"+(trash?"?trash=1":archived?"?archives=1":"")) as {conductors:Edition[];canDelete:boolean};setCanDelete(data.canDelete);setRows(data.conductors);}catch(e){setError(e instanceof Error?e.message:"Chargement impossible.");}finally{setLoading(false);}},[archived,trash]);
 useEffect(()=>{if(new URLSearchParams(window.location.search).get("prepare")){setStarted(true);setCreateOpen(true)}},[]);
 useEffect(()=>{const id=new URLSearchParams(window.location.search).get("edition");if(id&&/^[a-f0-9-]{36}$/i.test(id)){router.replace("/production/conducteurs/"+encodeURIComponent(id));return;}void load();},[load,router]);
 async function create(draft:EditionDraft){setBusy(true);setError("");try{const result=await authenticatedRequest("/api/production/conductors",{method:"POST",body:JSON.stringify(draft)}) as {conductor:Edition};open(result.conductor.id);return true;}catch(e){setError(e instanceof Error?e.message:"Création impossible.");return false;}finally{setBusy(false);}}
 return <main className={css.library}><header className={css.hero}><div><p className={css.kicker}>TV+ AOS / Production</p><h1>{createOpen?"Nouveau conducteur":"Conducteurs d’émissions"}</h1><p>{createOpen?"Choisissez une émission et sa date, puis préparez le déroulé manuellement ou avec l’IA.":"Horaires de Libreville · Les éditions du jour apparaissent en premier."}</p></div>
 <button disabled={busy||loading} className={css.primary} onClick={()=>{if(view!=="active")switchView("active");setStarted(true);setCreateOpen(!createOpen);window.scrollTo(0,0)}}>{createOpen?"← Retour à la liste":started?"Reprendre la création":"+ Créer un conducteur"}</button></header>
 {notice&&<p role="status">{notice}</p>}
 {error&&<p role="alert" className={css.error}>{error}</p>}
 <datalist id="tv-presenters">{Array.from(new Set(rows.map(r=>r.presenter_name).filter(Boolean))).map(n=><option key={n} value={n}/>)}</datalist>
 {started&&<div hidden={!createOpen}><section className={css.createPanel}><div className={css.draftBar}><span>La saisie reste disponible tant que cette page est ouverte.</span><button className={css.secondary} disabled={busy||loading} onClick={async()=>{if(await confirmAction("Effacer la saisie en cours et repartir de zéro ?"))setGeneration(n=>n+1)}}>Recommencer</button></div><ConductorCreator key={generation} saving={busy||loading} conductors={rows} create={create} open={open}/></section></div>}
 {!createOpen&&<>
 <section className={css.controls} aria-label="Organisation des conducteurs">
 <div className={css.tabs}>{[["active","Conducteurs"],...(canDelete?[["archives","Archives"],["trash","Corbeille"]]:[])].map(([id,label])=><button key={id} disabled={busy||loading} aria-pressed={view===id} onClick={()=>{if(view!==id)switchView(id)}}>{label}</button>)}
 <button disabled={loading||busy} onClick={()=>void load()}>Actualiser</button></div>
 <div className={css.filters}>
 <label>Rechercher<input type="search" placeholder="Émission, présentateur, horaire…" value={query} onChange={e=>{setQuery(e.target.value);setLimit(12)}}/></label>
 <label>Date de diffusion<input type="date" value={day} onChange={e=>{setDay(e.target.value);setPeriod("all");setLimit(12)}}/></label>
 {!archived&&<label>Statut<select value={status} onChange={e=>{setStatus(e.target.value);setLimit(12)}}><option value="">Tous les statuts</option>{Array.from(new Set(rows.map(r=>["clos","archive","transfere_antenne"].includes(r.workflow_state)?r.workflow_state:"saved"))).map(k=><option key={k} value={k}>{k==="saved"?"Enregistré":labels[k]||k}</option>)}</select></label>}
 </div>
 <div className={css.period}>{[["all","Toutes les dates"],["today","Aujourd’hui"],["future","À venir"],["past","Passées"]].map(([id,label])=><button key={id} aria-pressed={!day&&period===id} onClick={()=>{setDay("");setPeriod(id);setLimit(12)}}>{label}</button>)}
 {(query||day||status||period!=="all")&&<button onClick={reset}>Effacer les filtres</button>}
 <strong aria-live="polite">{filtered.length} édition{filtered.length!==1?"s":""}</strong></div>
 </section>
 {loading?<p role="status">Chargement des éditions…</p>:visibleDates.map(date=><section key={date} className={css.dayGroup}><h2>{date===today?"Aujourd’hui · ":""}{new Date(date+"T12:00:00Z").toLocaleDateString("fr-FR",{weekday:"long",day:"numeric",month:"long",year:"numeric",timeZone:"Africa/Libreville"})}</h2><div className={css.editions}>{visible.filter(r=>r.air_date===date).map(r=><article key={r.id} className={css.edition}><div className={css.info}><span className={css.kicker}> {findShow(r.name)?.description??"Édition spéciale"}</span><h3>{r.name.split(" · ")[0]}</h3><p>{r.name.split(" · ").slice(1).join(" · ")||hour(r)||"Horaire non renseigné"}</p><p>{r.presenter_name||"Présentation à préciser"}</p></div><span data-stage={r.workflow_state} className={css.state}>{labels[r.workflow_state]||r.workflow_state}</span><div className={css.commands}>
 {archived||trash?<button className={css.secondary} disabled={busy} onClick={()=>void act(r,trash?"recover":"restore")}>Restaurer</button>:<>
 <Link className={css.primary} href={"/production/conducteurs/"+r.id}>Ouvrir</Link><Link className={css.secondary} href={"/production/presentateur?edition="+encodeURIComponent(r.id)}>Écrire les textes</Link><LaunchEditionButton id={r.id} state={r.workflow_state} disabled={busy||loading}/>
 {(canDelete||r.show_id||r.workflow_state==="clos")&&<button className={css.secondary} aria-expanded={more===r.id} onClick={()=>setMore(more===r.id?"":r.id)}>Actions {more===r.id?"−":"+"}</button>}
 {more===r.id&&<div className={css.extras}>
 {canDelete&&<EditionQR id={r.id}/>}
 {r.show_id&&<details><summary className="cursor-pointer text-sm font-semibold text-blue-800">Dupliquer</summary>
 <form className="mt-2 flex flex-wrap gap-2" onSubmit={e=>{e.preventDefault();void act(r,"copy",String(new FormData(e.currentTarget).get("date")))}}>
 <input required type="date" name="date" aria-label="Nouvelle date de diffusion" className="rounded-lg border p-2"/><button className={css.secondary} disabled={busy}>Dupliquer</button></form>
 <small>Si l’édition existe déjà, elle sera ouverte sans modification.</small></details>}
 {canDelete&&["brouillon","en_construction","modifie","a_valider","valide","clos"].includes(r.workflow_state)&&<button className={css.remove} disabled={busy} onClick={()=>void act(r,"trash")}>Supprimer</button>}
 {r.workflow_state==="clos"&&<button className={css.secondary} disabled={busy} onClick={()=>void act(r,"archive")}>Archiver</button>}</div>}</>}</div></article>)}</div></section>)}
 {!loading&&limit<filtered.length&&<button className={css.secondary} onClick={()=>setLimit(n=>n+12)}>Afficher les éditions suivantes ({filtered.length-limit} restantes)</button>}
 {!loading&&!!rows.length&&!filtered.length&&<p role="status">Aucun conducteur ne correspond aux filtres.</p>}
 {!loading&&!rows.length&&<p>{trash?"La corbeille est vide.":archived?"Aucune édition archivée.":"Créez votre premier conducteur."}</p>}</>}</main>;
}
