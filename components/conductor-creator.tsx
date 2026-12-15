"use client";

import {BlockComposer} from "./block-composer";
import {validLine,requiresResponsible,type Line} from "@/lib/rundown";
import {useState} from "react";
import {workDay} from "@/lib/newsroom";
import {editionName,findShow,timeSlot} from "@/lib/show-catalog";
import {ShowPicker} from "./show-picker";
import styles from "./show-picker.module.css";

export type EditionDraft={presenter:string;opening:string;closing:string;sequences:Line[];name:string;airDate:string;showId:string;start:string;minutes:number;subtitle:string};
type Existing={show_id?:string|null;id:string;name:string;air_date:string};
export function ConductorCreator({saving,conductors,create,open,metadataOnly=false}:{
  metadataOnly?:boolean; saving:boolean; conductors:Existing[]; create:(draft:EditionDraft)=>Promise<boolean>; open:(id:string)=>void
}){
  const [rows,update]=useState<Line[]>([]);
  const [resetKey,setResetKey]=useState(0);
  const [name,setName]=useState("");
  const [special,setSpecial]=useState(false);
  const [date,setDate]=useState(()=>workDay());
  const [start,setStart]=useState("");
  const [duration,setDuration]=useState("");
  const [subtitle,setSubtitle]=useState("");
  const [presenter,setPresenter]=useState("");
  const [opening,setOpening]=useState("");
  const [closing,setClosing]=useState("");
  const show=special?undefined:findShow(name);
  const minutes=Number(duration);
  const slot=timeSlot(start,minutes);
  const title=editionName(name.replaceAll(" · "," — "),start,minutes,subtitle);
  const existing=conductors.find(c=>c.air_date===date&&(show?c.show_id===show.id||(!c.show_id&&findShow(c.name)?.id===show.id):c.name.toLowerCase()===title.toLowerCase()));
  const sunday=new Date(date+"T12:00:00Z").getUTCDay()===0;
  const offGrid=Boolean(date&&show?.schedule&&sunday!==(show.schedule==="sunday"));
  function select(value:string){
    const next=findShow(value);
    setName(value);setSpecial(!value);setStart(next?.start??"");setDuration(next?.minutes?.toString()??"");
  }
  return <form className={styles.creator} onSubmit={async event=>{
    event.preventDefault();
    if(existing){open(existing.id);return;}
    if(saving||!slot||!name.trim()||title.length>120||!date)return;
    if((rows.length>100||!rows.every(validLine)))return;
    const ok=await create({presenter,opening,closing,sequences:rows,name:title,airDate:date,showId:show?.id??"custom",start,minutes,subtitle:subtitle.trim()});
    if(ok){setPresenter("");setOpening("");setClosing("");setSubtitle("");update([]);setResetKey(k=>k+1)}
  }}>
    <fieldset disabled={saving}>
      <div className={styles.intro}>
        <div><small>TV+ Afrique · Antenne</small><h2>Nouveau conducteur</h2></div>
        <button type="button" aria-pressed={special} onClick={()=>{select("");setSpecial(!special)}}>{special?"Retour à la grille":"+ Édition spéciale"}</button>
      </div>
      {special?<label>Nom de l’émission<input required maxLength={70} value={name} placeholder="Nom du programme" onChange={e=>setName(e.target.value)}/></label>:
        <ShowPicker value={name} onChange={select}/>}
      <div className={styles.fields}>
        <label>Date de diffusion<input type="date" required value={date} onChange={e=>setDate(e.target.value)}/></label>
        <label>Heure de Libreville<input type="time" required value={start} onChange={e=>setStart(e.target.value)}/></label>
        <label>Durée en minutes<input type="number" required min={1} max={1440} value={duration} placeholder="Durée" onChange={e=>setDuration(e.target.value)}/></label>
        <label>Thème ou édition · facultatif<input maxLength={80} value={subtitle} onChange={e=>setSubtitle(e.target.value)} placeholder="Ex. Spéciale inondations"/></label>
      </div>
      {!existing&&<div className="grid gap-3 md:grid-cols-2">
        <label className="md:col-span-2">Présentation<input list="tv-presenters" maxLength={200} value={presenter} onChange={e=>setPresenter(e.target.value)} placeholder="Présentateur ou binôme"/></label>
        <label>Texte d’ouverture<textarea className="w-full rounded-xl border p-3" rows={3} maxLength={5000} value={opening} onChange={e=>setOpening(e.target.value)}/></label>
        <label>Texte de clôture<textarea className="w-full rounded-xl border p-3" rows={3} maxLength={5000} value={closing} onChange={e=>setClosing(e.target.value)}/></label>
      </div>}
      {offGrid&&<p role="status">Cette date est hors de la grille habituelle. Vous pouvez maintenir cette édition.</p>}
      {title.length>120&&<p role="alert">Raccourcissez le titre de {title.length-120} caractères.</p>}
      {!metadataOnly&&!existing&&<><BlockComposer key={resetKey} rows={rows} update={update} start={start} target={minutes*60}/>{rows.some(r=>requiresResponsible(r.kind)&&!r.responsibleMemberId||r.kind==="Débat"&&(!r.speakerIds||r.speakerIds.length<2))&&<p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Chaque reportage et duplex doit avoir un JRI responsable et chaque débat deux à quatre intervenants réservés avant la création.</p>}</>}
      {existing&&rows.length>0&&<p role="status">Le brouillon ne sera pas ajouté à une édition existante. Changez la date pour créer une autre édition.</p>}
      <div className={styles.preview}>
        <div aria-live="polite"><small>{date?new Date(date+"T12:00:00Z").toLocaleDateString("fr-FR",{dateStyle:"full"}):"Date à choisir"}</small>
          <strong>{name.trim()?(title||name):"Sélectionnez une émission"}</strong>
          {existing&&<p>Ce conducteur existe déjà pour cette date.</p>}
        </div>
        <button type="submit" formNoValidate={!!existing} disabled={saving||(!existing&&(!rows.every(validLine)||!date||!name.trim()||!slot||title.length>120))}>{saving?"Création…":existing?"Ouvrir le conducteur":"Créer l’édition →"}</button>
      </div>
    </fieldset>
  </form>
}
