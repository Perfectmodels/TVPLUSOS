"use client";

import {useState} from "react";
import {normalizeShow,period,findShow,type Show} from "@/lib/show-catalog";
import {useShowCatalog} from "@/lib/use-show-catalog";
import styles from "./show-picker.module.css";

export function ShowPicker({value,onChange,compact=false,catalog}:{value:string;onChange:(name:string)=>void;compact?:boolean;catalog?:readonly Show[]}){
  const [term,search]=useState("");
  const [group,filter]=useState("Grille");
  const live=useShowCatalog(catalog===undefined);
  const shows=catalog??live.shows;
  const selected=findShow(value,shows);
  if(catalog===undefined&&live.loading)return <p role="status">Chargement des émissions…</p>;
  if(catalog===undefined&&live.error)return <p role="alert">{live.error} <button type="button" onClick={()=>void live.load()}>Réessayer</button></p>;
  if(compact)return <>
    <input className="w-full rounded-lg border px-3 py-2" list="tv-show-options" maxLength={120}
      value={value} placeholder="Choisir ou saisir une émission" onChange={e=>onChange(e.target.value)} />
    <datalist id="tv-show-options">{shows.filter(s=>!s.archive).map(s=><option value={s.name} key={s.id}>{period(s)}</option>)}</datalist>
  </>;
  const matches=shows.filter(s=>term.trim()?[s.name,s.description,...s.aliases].some(label=>normalizeShow(label).includes(normalizeShow(term))):
    group==="Toutes"|| (group==="Archives"?s.archive:!s.archive));
  return <div>
    <div className={styles.toolbar}>
      <div>{["Grille","Archives","Toutes"].map(key=><button key={key} type="button" aria-pressed={!term&&key===group}
        onClick={()=>{filter(key);search("")}}>{key}</button>)}</div>
      <input type="search" aria-label="Rechercher une émission" value={term} placeholder="Rechercher une émission…" onChange={e=>search(e.target.value)} />
    </div>
    <div className={styles.cards}>
      {matches.map((s)=><button key={s.id} type="button" disabled={!!s.archive} aria-pressed={selected?.id===s.id} onClick={()=>onChange(s.name)}>
        <small><span>{s.description}</span><span aria-hidden="true">{selected?.id===s.id?"✓":"＋"}</span></small>
        <strong>{s.name}</strong><span>{period(s)}</span>
      </button>)}
      {!matches.length&&<p>Aucun résultat. Utilisez une édition spéciale.</p>}
    </div>
  </div>
}
