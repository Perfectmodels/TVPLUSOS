"use client";
import Link from "next/link";
import {useEffect,useState,useCallback} from "react";
import {useRouter} from "next/navigation";
import {authenticatedRequest} from "@/lib/api-client";
import {ConductorCreator,type EditionDraft} from "./conductor-creator";
import {findShow} from "@/lib/show-catalog";
import css from "./antenna-studio.module.css";
type Edition={id:string;name:string;air_date:string};
export function ConductorLibrary(){
 const router=useRouter();
 const [rows,setRows]=useState<Edition[]>([]),[createOpen,setCreateOpen]=useState(false),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState(""),[query,setQuery]=useState("");
 const open=(id:string)=>router.push("/production/conducteurs/"+encodeURIComponent(id));
 const load=useCallback(async()=>{setLoading(true);setError("");try{const data=await authenticatedRequest("/api/production/conductors") as {conductors:Edition[]};setRows(data.conductors);}catch(e){setError(e instanceof Error?e.message:"Chargement impossible.");}finally{setLoading(false);}},[]);
 useEffect(()=>{const id=new URLSearchParams(window.location.search).get("edition");if(id&&/^[a-f0-9-]{36}$/i.test(id)){router.replace("/production/conducteurs/"+encodeURIComponent(id));return;}void load();},[load,router]);
 async function create(draft:EditionDraft){setBusy(true);setError("");try{const result=await authenticatedRequest("/api/production/conductors",{method:"POST",body:JSON.stringify({...draft,sequences:[]})}) as {conductor:Edition};open(result.conductor.id);return true;}catch(e){setError(e instanceof Error?e.message:"Création impossible.");return false;}finally{setBusy(false);}}
 return <main className={css.library}><header className={css.hero}><div><p className={css.kicker}>TV+ AOS / Production</p><h1>Conducteurs d’émissions</h1><p>Une édition, un espace de rédaction, une régie dédiée.</p></div><button className={css.primary} onClick={()=>setCreateOpen(v=>!v)}>{createOpen?"Fermer la création":"+ Nouvelle édition"}</button></header>
 {error&&<p role="alert" className={css.error}>{error}</p>}
 {createOpen&&<section className={css.createPanel}><ConductorCreator metadataOnly saving={busy} conductors={rows} create={create} open={open}/></section>}
 <div className={css.toolbar}><h2>Éditions enregistrées <span>{rows.length}</span></h2><input aria-label="Rechercher une édition" placeholder="Émission ou date…" value={query} onChange={e=>setQuery(e.target.value)}/><button className={css.secondary} onClick={()=>void load()}>Actualiser</button></div>
 {loading?<p role="status">Chargement des éditions…</p>:<div className={css.editions}>{rows.filter(r=>(r.name+" "+r.air_date).toLowerCase().includes(query.toLowerCase())).map(r=><article key={r.id} className={css.edition}><span className={css.kicker}>{r.air_date} · {findShow(r.name)?.description??"Édition spéciale"}</span><h3>{r.name.split(" · ")[0]}</h3><p>{r.name.split(" · ").slice(1).join(" · ")||"Horaire non renseigné"}</p><div><Link className={css.primary} href={"/production/conducteurs/"+r.id}>Studio de rédaction</Link><Link className={css.secondary} href={"/production/regie?edition="+r.id}>Régie →</Link></div></article>)}</div>}
 {!loading&&!rows.length&&<p>Aucune édition. Créez votre premier conducteur.</p>}</main>;
}
