"use client";
import {EditionQR} from "./edition-qr";
import Link from "next/link";
import {useEffect,useState,useCallback} from "react";
import {useRouter} from "next/navigation";
import {authenticatedRequest} from "@/lib/api-client";
import {ConductorCreator,type EditionDraft} from "./conductor-creator";
import {findShow} from "@/lib/show-catalog";
import css from "./antenna-studio.module.css";
type Edition={workflow_state:string;presenter_name:string;show_id:string|null;updated_at:string;id:string;name:string;air_date:string};
export function ConductorLibrary(){
 const router=useRouter();
 const [rows,setRows]=useState<Edition[]>([]),[createOpen,setCreateOpen]=useState(false),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState(""),[query,setQuery]=useState("");
 const [view,setView]=useState("active"),[canDelete,setCanDelete]=useState(false),[notice,setNotice]=useState("");
 const archived=view==="archives",trash=view==="trash";
 function switchView(next:string){setRows([]);setDay("");setQuery("");setCreateOpen(false);setNotice("");setView(next)}
 const [day,setDay]=useState("");
 const today=new Intl.DateTimeFormat("sv-SE",{timeZone:"Africa/Libreville"}).format(new Date());
 const normalize=(v:string)=>v.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
 const filtered=rows.filter(r=>(!day||r.air_date===day)&&normalize([r.name,r.presenter_name,r.air_date,r.workflow_state].join(" ")).includes(normalize(query.trim())));
 const dates=Array.from(new Set(filtered.map(r=>r.air_date))).sort((a,b)=>a===b?0:a===today?-1:b===today?1:b.localeCompare(a));
 async function act(row:Edition,action:"copy"|"archive"|"restore"|"trash"|"recover",date?:string){
  setNotice("");
  if(action==="trash"&&!window.confirm("Supprimer le conducteur « "+row.name+" » du "+row.air_date+" ?\nVous pourrez le restaurer avec ses séquences depuis la corbeille."))return;
  if(action==="archive"&&!window.confirm("Archiver ce conducteur et conserver ses séquences ?"))return;
  setBusy(true);setError("");
  try{
   const res=await authenticatedRequest("/api/production/conductors/"+row.id+"/edition",{method:"POST",body:JSON.stringify({action,date,version:row.updated_at})}) as {conductor:Edition};
   if(action==="copy")open(res.conductor.id);else {await load();setNotice(action==="trash"?"Conducteur déplacé dans la corbeille.":action==="archive"?"Conducteur archivé.":"Conducteur restauré.");}
  }catch(e){setError(e instanceof Error?e.message:"Opération impossible.");}finally{setBusy(false);}
 }
 const open=(id:string)=>router.push("/production/conducteurs/"+encodeURIComponent(id));
 const load=useCallback(async()=>{setLoading(true);setError("");try{const data=await authenticatedRequest("/api/production/conductors"+(trash?"?trash=1":archived?"?archives=1":"")) as {conductors:Edition[];canDelete:boolean};setCanDelete(data.canDelete);setRows(data.conductors);}catch(e){setError(e instanceof Error?e.message:"Chargement impossible.");}finally{setLoading(false);}},[archived,trash]);
 useEffect(()=>{if(new URLSearchParams(window.location.search).get("prepare"))setCreateOpen(true)},[]);
 useEffect(()=>{const id=new URLSearchParams(window.location.search).get("edition");if(id&&/^[a-f0-9-]{36}$/i.test(id)){router.replace("/production/conducteurs/"+encodeURIComponent(id));return;}void load();},[load,router]);
 async function create(draft:EditionDraft){setBusy(true);setError("");try{const result=await authenticatedRequest("/api/production/conductors",{method:"POST",body:JSON.stringify(draft)}) as {conductor:Edition};open(result.conductor.id);return true;}catch(e){setError(e instanceof Error?e.message:"Création impossible.");return false;}finally{setBusy(false);}}
 return <main className={css.library}><header className={css.hero}><div><p className={css.kicker}>TV+ AOS / Production</p><h1>Conducteurs d’émissions</h1><p>Ouvrez un conducteur pour préparer ses séquences ou accédez à la régie pour le direct.</p></div><button aria-expanded={createOpen} className={css.primary} onClick={()=>{if(view!=="active")switchView("active");setCreateOpen(v=>!v)}}>{createOpen?"Fermer la création":"+ Créer un conducteur"}</button></header>
 {notice&&<p role="status">{notice}</p>}
 {error&&<p role="alert" className={css.error}>{error}</p>}
 <datalist id="tv-presenters">{Array.from(new Set(rows.map(r=>r.presenter_name).filter(Boolean))).map(n=><option key={n} value={n}/>)}</datalist>
 {!archived&&createOpen&&<section className={css.createPanel}><ConductorCreator saving={busy} conductors={rows} create={create} open={open}/></section>}
 <div className={css.toolbar}><button className={css.secondary} disabled={busy||loading} onClick={()=>switchView(view==="active"?"archives":"active")}>{view==="active"?"Archives":"Retour aux conducteurs"}</button>
 {canDelete&&!trash&&<button disabled={busy||loading} className={css.secondary} onClick={()=>switchView("trash")}>Corbeille</button>}<h2>{trash?"Corbeille":archived?"Archives":"Conducteurs"} <span>{filtered.length}</span></h2><input aria-label="Rechercher une édition" placeholder="Émission, présentateur, statut…" value={query} onChange={e=>setQuery(e.target.value)}/><input aria-label="Date de diffusion" type="date" value={day} onChange={e=>setDay(e.target.value)}/>
 <button className={css.secondary} aria-pressed={day===today} onClick={()=>setDay(day===today?"":today)}>Aujourd’hui</button>
 {(day||query)&&<button className={css.secondary} onClick={()=>{setDay("");setQuery("")}}>Effacer les filtres</button>}
 <button className={css.secondary} disabled={loading||busy} onClick={()=>void load()}>Actualiser</button></div>
 {loading?<p role="status">Chargement des éditions…</p>:dates.map(date=><section key={date} className={css.dayGroup}><h2>{date===today?"Aujourd’hui · ":""}{new Date(date+"T12:00:00Z").toLocaleDateString("fr-FR",{weekday:"long",day:"numeric",month:"long",year:"numeric",timeZone:"Africa/Libreville"})}</h2><div className={css.editions}>{filtered.filter(r=>r.air_date===date).map(r=><article key={r.id} className={css.edition}><div className={css.info}><span className={css.kicker}> {findShow(r.name)?.description??"Édition spéciale"}</span><h3>{r.name.split(" · ")[0]}</h3><p>{r.name.split(" · ").slice(1).join(" · ")||"Horaire non renseigné"}</p><p>{r.presenter_name||"Présentation à préciser"}</p></div><span className={css.state}>{r.workflow_state.replaceAll("_"," ")}</span><div className={css.commands}>
 {archived||trash?<button className={css.secondary} disabled={busy} onClick={()=>void act(r,trash?"recover":"restore")}>Restaurer</button>:<>
 <Link className={css.primary} href={"/production/conducteurs/"+r.id}>Ouvrir le conducteur</Link><Link className={css.secondary} href={"/production/regie?edition="+r.id}>Accéder à la régie</Link>
 {canDelete&&<EditionQR id={r.id}/>}
 {r.show_id&&<details><summary className="cursor-pointer text-sm font-semibold text-blue-800">Dupliquer</summary>
 <form className="mt-2 flex flex-wrap gap-2" onSubmit={e=>{e.preventDefault();void act(r,"copy",String(new FormData(e.currentTarget).get("date")))}}>
 <input required type="date" name="date" aria-label="Nouvelle date de diffusion" className="rounded-lg border p-2"/><button className={css.secondary} disabled={busy}>Dupliquer</button></form>
 <small>Si l’édition existe déjà, elle sera ouverte sans modification.</small></details>}
 {canDelete&&["brouillon","en_construction","modifie","a_valider","valide","clos"].includes(r.workflow_state)&&<button className={css.remove} disabled={busy} onClick={()=>void act(r,"trash")}>Supprimer</button>}
 {r.workflow_state==="clos"&&<button className={css.secondary} disabled={busy} onClick={()=>void act(r,"archive")}>Archiver</button>}</>}</div></article>)}</div></section>)}
 {!loading&&!!rows.length&&!filtered.length&&<p role="status">Aucun conducteur ne correspond aux filtres.</p>}
 {!loading&&!rows.length&&<p>{trash?"La corbeille est vide.":archived?"Aucune édition archivée.":"Créez votre premier conducteur."}</p>}</main>;
}
