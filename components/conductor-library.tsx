"use client";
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
 const [archived,setArchived]=useState(false);
 async function act(row:Edition,action:"copy"|"archive"|"restore",date?:string){
  if(action==="archive"&&!window.confirm("Archiver ce conducteur et conserver ses séquences ?"))return;
  setBusy(true);setError("");
  try{
   const res=await authenticatedRequest("/api/production/conductors/"+row.id+"/edition",{method:"POST",body:JSON.stringify({action,date,version:row.updated_at})}) as {conductor:Edition};
   if(action==="copy")open(res.conductor.id);else await load();
  }catch(e){setError(e instanceof Error?e.message:"Opération impossible.");}finally{setBusy(false);}
 }
 const open=(id:string)=>router.push("/production/conducteurs/"+encodeURIComponent(id));
 const load=useCallback(async()=>{setLoading(true);setError("");try{const data=await authenticatedRequest("/api/production/conductors"+(archived?"?archives=1":"")) as {conductors:Edition[]};setRows(data.conductors);}catch(e){setError(e instanceof Error?e.message:"Chargement impossible.");}finally{setLoading(false);}},[archived]);
 useEffect(()=>{const id=new URLSearchParams(window.location.search).get("edition");if(id&&/^[a-f0-9-]{36}$/i.test(id)){router.replace("/production/conducteurs/"+encodeURIComponent(id));return;}void load();},[load,router]);
 async function create(draft:EditionDraft){setBusy(true);setError("");try{const result=await authenticatedRequest("/api/production/conductors",{method:"POST",body:JSON.stringify(draft)}) as {conductor:Edition};open(result.conductor.id);return true;}catch(e){setError(e instanceof Error?e.message:"Création impossible.");return false;}finally{setBusy(false);}}
 return <main className={css.library}><header className={css.hero}><div><p className={css.kicker}>TV+ AOS / Production</p><h1>Conducteurs d’émissions</h1><p>Une édition, un espace de rédaction, une régie dédiée.</p></div><button className={css.primary} onClick={()=>{setArchived(false);setCreateOpen(v=>!v)}}>{createOpen?"Fermer la création":"+ Nouvelle édition"}</button></header>
 {error&&<p role="alert" className={css.error}>{error}</p>}
 <datalist id="tv-presenters">{Array.from(new Set(rows.map(r=>r.presenter_name).filter(Boolean))).map(n=><option key={n} value={n}/>)}</datalist>
 {!archived&&createOpen&&<section className={css.createPanel}><ConductorCreator saving={busy} conductors={rows} create={create} open={open}/></section>}
 <div className={css.toolbar}><button className={css.secondary} disabled={busy||loading} onClick={()=>{setRows([]);setQuery("");setCreateOpen(false);setArchived(!archived)}}>{archived?"Retour aux éditions":"Archives"}</button><h2>{archived?"Archives":"Éditions enregistrées"} <span>{rows.length}</span></h2><input aria-label="Rechercher une édition" placeholder="Émission ou date…" value={query} onChange={e=>setQuery(e.target.value)}/><button className={css.secondary} onClick={()=>void load()}>Actualiser</button></div>
 {loading?<p role="status">Chargement des éditions…</p>:<div className={css.editions}>{rows.filter(r=>(r.name+" "+r.air_date+" "+r.presenter_name).toLowerCase().includes(query.toLowerCase())).map(r=><article key={r.id} className={css.edition}><span className={css.kicker}>{r.air_date} · {findShow(r.name)?.description??"Édition spéciale"}</span><h3>{r.name.split(" · ")[0]}</h3><p>{r.name.split(" · ").slice(1).join(" · ")||"Horaire non renseigné"}</p><p>{r.presenter_name||"Présentation à préciser"} · {r.workflow_state.replaceAll("_"," ")}</p>
 {archived?<button className={css.secondary} disabled={busy} onClick={()=>void act(r,"restore")}>Restaurer</button>:<>
 <div><Link className={css.primary} href={"/production/conducteurs/"+r.id}>Studio de rédaction</Link><Link className={css.secondary} href={"/production/regie?edition="+r.id}>Régie →</Link></div>
 {r.show_id&&<details><summary className="cursor-pointer text-sm font-semibold text-blue-800">Dupliquer pour une autre date</summary>
 <form className="mt-2 flex flex-wrap gap-2" onSubmit={e=>{e.preventDefault();void act(r,"copy",String(new FormData(e.currentTarget).get("date")))}}>
 <input required type="date" name="date" aria-label="Nouvelle date de diffusion" className="rounded-lg border p-2"/><button className={css.secondary} disabled={busy}>Dupliquer</button></form>
 <small>Si l’édition existe déjà, elle sera ouverte sans modification.</small></details>}
 {r.workflow_state==="clos"&&<button className={css.secondary} disabled={busy} onClick={()=>void act(r,"archive")}>Archiver</button>}</>}</article>)}</div>}
 {!loading&&!rows.length&&<p>{archived?"Aucune édition archivée.":"Créez votre premier conducteur."}</p>}</main>;
}
