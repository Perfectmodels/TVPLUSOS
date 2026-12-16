"use client";


import {confirmAction} from "@/components/action-confirmation";
import {authenticatedRequest} from "@/lib/api-client";
import {BlockComposer} from "./block-composer";
import {validLine,requiresResponsible,type Line} from "@/lib/rundown";
import {useShowCatalog} from "@/lib/use-show-catalog";
import {useEffect,useRef,useState} from "react";
import {workDay} from "@/lib/newsroom";
import {editionName,findShow,timeSlot} from "@/lib/show-catalog";
import {ShowPicker} from "./show-picker";
import {buildShowTemplate,showTemplate} from "@/lib/show-rundown-templates";
import styles from "./show-picker.module.css";

export type EditionDraft={presenter:string;opening:string;closing:string;sequences:Line[];name:string;airDate:string;showId:string;start:string;minutes:number;subtitle:string};
type Existing={show_id?:string|null;id:string;name:string;air_date:string};
export function ConductorCreator({saving,conductors,create,open,metadataOnly=false}:{
  metadataOnly?:boolean; saving:boolean; conductors:Existing[]; create:(draft:EditionDraft)=>Promise<boolean>; open:(id:string)=>void
}){
  const [generated,setGenerated]=useState(false);
  const [brief,setBrief]=useState(""),[generating,setGenerating]=useState(false),[aiError,setAiError]=useState("");
  const [rows,update]=useState<Line[]>([]);
  const [themes,setThemes]=useState<string[]>([]),[modelError,setModelError]=useState(""),[modelApplied,setModelApplied]=useState(false),[reportTitles,setReportTitles]=useState("");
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
  const catalog=useShowCatalog();
  const prepared=useRef(false);
  useEffect(()=>{
    if(prepared.current||catalog.loading||catalog.error)return;
    const pick=findShow(new URLSearchParams(window.location.search).get("prepare")||"",catalog.shows);
    if(!pick||pick.archive)return;
    prepared.current=true;setName(pick.name);setStart(pick.start??"");setDuration(String(pick.minutes));
  },[catalog.shows,catalog.loading,catalog.error]);
  const show=special?undefined:findShow(name,catalog.shows);
  const minutes=Number(duration);
  const model=show?showTemplate(show):null;
  const reportCount=show?.id==="12-45"?20:show?.id==="120-minutes"?8:0;
  const slot=timeSlot(start,minutes);
  const title=editionName(name.replaceAll(" · "," — "),start,minutes,subtitle);
  const existing=conductors.find(c=>c.air_date===date&&(show?c.show_id===show.id||(!c.show_id&&findShow(c.name,catalog.shows)?.id===show.id):c.name.toLowerCase()===title.toLowerCase()));
  const sunday=new Date(date+"T12:00:00Z").getUTCDay()===0;
  const offGrid=Boolean(date&&show?.schedule&&sunday!==(show.schedule==="sunday"));
  function select(value:string){
    const next=findShow(value,catalog.shows);
    setThemes([]);setReportTitles("");setModelError("");setModelApplied(false);setName(value);setSpecial(false);setStart(next?.start??"");setDuration(next?.minutes?.toString()??"");
  }
  return <form className={styles.creator} onSubmit={async event=>{
    event.preventDefault();
    if(existing){open(existing.id);return;}
    if(saving||!slot||!name.trim()||title.length>120||!date||!special&&(!show||show.archive||catalog.loading||!!catalog.error))return;
    if((rows.length>100||!rows.every(validLine)))return;
    const ok=await create({presenter,opening,closing,sequences:rows,name:title,airDate:date,showId:show?.id??"custom",start,minutes,subtitle:subtitle.trim()});
    if(ok){setGenerated(false);setModelApplied(false);setThemes([]);setReportTitles("");setPresenter("");setOpening("");setClosing("");setSubtitle("");update([]);setResetKey(k=>k+1)}
  }}>
    <fieldset disabled={saving||generating}>
      <div className={styles.intro}>
        <div><small>TV+ Afrique · Antenne</small><h2>Nouveau conducteur</h2></div>
        <button type="button" aria-pressed={special} onClick={()=>{select("");setSpecial(!special)}}>{special?"Retour à la grille":"+ Édition spéciale"}</button>
      </div>
      {special?<label>Nom de l’émission<input required maxLength={70} value={name} placeholder="Nom du programme" onChange={e=>setName(e.target.value)}/></label>:
        <>{catalog.loading?<p>Chargement des émissions…</p>:catalog.error?<p role="alert">{catalog.error} <button type="button" onClick={()=>void catalog.load()}>Réessayer</button></p>:<ShowPicker value={name} onChange={select} catalog={catalog.shows}/>}</>}
      <div className={styles.fields}>
        <label>Date de diffusion<input type="date" required value={date} onChange={e=>setDate(e.target.value)}/></label>
        <label>Heure de Libreville<input type="time" required value={start} onChange={e=>setStart(e.target.value)}/></label>
        <label>Durée en minutes<input type="number" required min={1} max={1440} value={duration} placeholder="Durée" onChange={e=>setDuration(e.target.value)}/></label>
        <label>Thème ou édition · facultatif<input maxLength={80} value={subtitle} onChange={e=>setSubtitle(e.target.value)} placeholder="Ex. Spéciale inondations"/></label>
      </div>
      {!existing&&<details className="rounded-xl border bg-white p-3"><summary className="cursor-pointer font-semibold text-navy">Présentateur et textes d’ouverture / de fin (facultatif)</summary><div className="mt-3 grid gap-3 md:grid-cols-2">
        <label className="md:col-span-2">Présentation<input list="tv-presenters" maxLength={200} value={presenter} onChange={e=>setPresenter(e.target.value)} placeholder="Présentateur ou binôme"/></label>
        <label>Texte d’ouverture<textarea className="w-full rounded-xl border p-3" rows={3} maxLength={5000} value={opening} onChange={e=>setOpening(e.target.value)}/></label>
        <label>Texte de clôture<textarea className="w-full rounded-xl border p-3" rows={3} maxLength={5000} value={closing} onChange={e=>setClosing(e.target.value)}/></label>
      </div></details>}
      {offGrid&&<p role="status">Cette date est hors de la grille habituelle. Vous pouvez maintenir cette édition.</p>}
      {title.length>120&&<p role="alert">Raccourcissez le titre de {title.length-120} caractères.</p>}
      {!metadataOnly&&!existing&&model&&<section className="space-y-3 rounded-xl border border-blue-200 bg-blue-50 p-4" aria-label="Modèle d’émission"><div className="flex flex-wrap items-center justify-between gap-2"><div><small className="font-semibold text-blue-800">MODÈLE PRÊT À ADAPTER</small><h3 className="text-lg font-bold text-navy">{model.label}</h3></div><span className="rounded-full bg-white px-3 py-1 text-xs font-semibold">{model.historical?"Inspiré des conducteurs historiques":"Proposition à valider"}</span></div><p className="text-sm text-slate-700">{model.source}</p><p className="text-sm font-semibold">{model.blocks.length} blocs · {model.blocks.reduce((s,b)=>s+b.rows.length,0)} séquences · {model.minutes} min de référence</p><div className="flex flex-wrap gap-2">{model.blocks.map((b,i)=><span key={i} className="rounded-lg border bg-white px-2 py-1 text-xs">{b.title}</span>)}</div><div className="grid gap-2 md:grid-cols-3">{Array.from({length:model.themeCount},(_,i)=><label key={i}>Thématique {i+1}<input maxLength={100} value={themes[i]??""} placeholder="À préciser" onChange={e=>setThemes(old=>{const next=[...old];next[i]=e.target.value;return next})}/></label>)}</div>{reportCount>0&&<label>Liste des reportages (facultatif) · un titre par ligne<textarea rows={5} maxLength={reportCount*111} className="w-full rounded-lg border p-3" placeholder={"Reportage 1\nReportage 2\n…"} value={reportTitles} onChange={e=>setReportTitles(e.target.value)}/><small>{reportTitles.split(/\r?\n/).filter(s=>s.trim()).length} / {reportCount} titres renseignés</small></label>}<button type="button" disabled={!slot} className="rounded-lg bg-navy px-4 py-3 text-sm font-bold text-white disabled:opacity-50" onClick={async()=>{if(rows.length&&!await confirmAction("Remplacer les séquences non enregistrées par ce modèle ?"))return;try{const titles=reportTitles.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);if(titles.length>reportCount)throw Error("Le modèle prévoit "+reportCount+" reportages ; réduisez la liste.");const draft=buildShowTemplate(model,minutes,themes,titles);update(draft);setResetKey(k=>k+1);setGenerated(false);setModelApplied(true);setModelError("");}catch(e){setModelError(e instanceof Error?e.message:"Modèle indisponible.")}}}>{modelApplied?"Réappliquer le modèle":"Utiliser ce modèle"}</button>{modelError&&<p role="alert" className="text-sm text-red-800">{modelError}</p>}{modelApplied&&<p role="status" className="text-sm text-blue-900">Modèle chargé. Adaptez les sujets, textes, durées et affectations ci-dessous. Les anciennes réservations et données de diffusion ne sont jamais reprises.</p>}{model.minutes!==minutes&&slot&&<p className="text-xs text-amber-800">Le minutage sera ajusté à la durée choisie. Pour le format 12’45, conservez 45 min pour garder les durées de reportage et de lancement prévues.</p>}</section>}
      {!metadataOnly&&!existing&&<><p className="rounded-lg bg-slate-50 p-3 text-sm">Vous pouvez créer le conducteur maintenant ou ajouter les séquences ici. Une fois les séquences enregistrées, vous pouvez lancer l’émission.</p><details open={generated||undefined} className="rounded-xl border border-blue-200 bg-blue-50 p-4"><summary className="cursor-pointer font-semibold text-navy">Générer les séquences avec l’IA (facultatif)</summary><div className="mt-3 grid gap-3">
 <label>Sujets à traiter avec l’IA<textarea className="w-full rounded-lg border p-3" rows={3} maxLength={3000} value={brief} onChange={e=>setBrief(e.target.value)} placeholder="Décrivez les thèmes et les angles de l’émission…"/></label>
 <button type="button" className="rounded-lg bg-blue-700 p-3 font-bold text-white" onClick={async()=>{
 if(!slot||!name.trim()||!date||!brief.trim()){setAiError("Choisissez une émission, une date et un créneau, puis saisissez un sujet.");return}
 if(rows.length&&!await confirmAction("Remplacer les séquences non enregistrées par la proposition IA si la génération réussit ?"))return;
 setGenerating(true);setAiError("");
 try{const draft=await authenticatedRequest("/api/production/conductors/preview/ai",{method:"POST",timeoutMs:45000,body:JSON.stringify({action:"generate",brief,name:title,date,start,minutes})}) as {rows:Line[]};
 if(!draft.rows?.length)throw Error("Aucune séquence générée.");setGenerated(true);update(draft.rows);setResetKey(k=>k+1)}
 catch(e){setAiError(e instanceof Error?e.message:"Génération impossible.")}finally{setGenerating(false)}
 }}>{generating?"Génération en cours…":"Générer avec l’IA"}</button>
 {generated&&rows.length>0&&<div role="status" className="space-y-2 rounded-lg bg-white p-3 text-sm text-slate-800">
 <strong>{rows.length} séquences · {Math.floor(rows.reduce((n,r)=>n+r.seconds,0)/60)} min · Brouillon non enregistré</strong>
 <p>{rows.every(validLine)?"Vous pouvez créer l’édition.":"Complétez les séquences suivantes avant de créer l’édition. Sélectionnez une ligne pour la retrouver."}</p>
 {rows.map((r,i)=>validLine({...r})?null:<button key={i} type="button" className="block rounded-lg border px-3 py-2 text-left text-blue-900" onClick={e=>{
 const el=e.currentTarget.closest("form")?.querySelectorAll<HTMLElement>("[data-sequence-editor]")[i];
 el?.scrollIntoView({block:"center"});el?.querySelector<HTMLElement>("input")?.focus({preventScroll:true})
 }}>{i+1}. {r.title} — {requiresResponsible(r.kind)&&!r.responsibleMemberId?"Choisir le JRI":r.kind==="Débat"?"Choisir les intervenants":"Vérifier les champs"}</button>)}
 <button type="button" className="rounded-lg border px-3 py-2 font-semibold" onClick={()=>{
 const url=URL.createObjectURL(new Blob([JSON.stringify({format:"tvplus-rundown-1",title,date,brief,rows},null,2)],{type:"application/json"}));
 const link=document.createElement("a");link.href=url;link.download="conducteur-"+date+".json";link.click();setTimeout(()=>URL.revokeObjectURL(url),5000)
 }}>Télécharger le brouillon</button>
 </div>}
 <details><summary className="cursor-pointer text-sm font-semibold">Reprendre un brouillon téléchargé</summary>
 <input type="file" accept=".json" onChange={async e=>{
 const file=e.target.files?.[0];e.target.value="";if(!file)return;
 try{
 if(file.size>1500000)throw Error();
 const data=JSON.parse(await file.text());
 if(data?.format!=="tvplus-rundown-1"||typeof data.brief!=="string"||data.brief.length>3000||!Array.isArray(data.rows)||!data.rows.length||data.rows.length>100||!data.rows.every((r:Line)=>r&&validLine({...r,responsibleMemberId:"pending",speakerIds:["a","b"]})&&(r.responsibleMemberId===undefined||typeof r.responsibleMemberId==="string")&&(r.speakerIds===undefined||Array.isArray(r.speakerIds)&&r.speakerIds.every(x=>typeof x==="string"))))throw Error();
 if(!slot||!name.trim()||data.title!==title||data.date!==date){setAiError("Sélectionnez la même émission, le même créneau et la même date que le brouillon.");return}
 if(rows.length&&!await confirmAction("Remplacer les séquences affichées par le brouillon téléchargé ?"))return;
 setBrief(data.brief);update(data.rows);setGenerated(true);setResetKey(k=>k+1);setAiError("")
 }catch{setAiError("Ce fichier de brouillon est invalide.")}
 }}/></details>
 {aiError&&<p role="alert" className="text-red-800">{aiError}</p>}</div></details><BlockComposer key={resetKey} rows={rows} update={update} start={start} target={minutes*60}/>{rows.some(r=>requiresResponsible(r.kind)&&!r.responsibleMemberId||r.kind==="Débat"&&(!r.speakerIds||r.speakerIds.length<2))&&<p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Chaque reportage et duplex doit avoir un JRI responsable et chaque débat deux à quatre intervenants réservés avant la création.</p>}</>}
      {existing&&rows.length>0&&<p role="status">Le brouillon ne sera pas ajouté à une édition existante. Changez la date pour créer une autre édition.</p>}
      <div className={styles.preview}>
        <div aria-live="polite"><small>{date?new Date(date+"T12:00:00Z").toLocaleDateString("fr-FR",{dateStyle:"full"}):"Date à choisir"}</small>
          <strong>{name.trim()?(title||name):"Sélectionnez une émission"}</strong>
          {existing&&<p>Ce conducteur existe déjà pour cette date.</p>}
        </div>
        <button type="submit" formNoValidate={!!existing} disabled={saving||(!existing&&(!rows.every(validLine)||!date||!name.trim()||!slot||title.length>120||!special&&(!show||!!show.archive||catalog.loading||!!catalog.error)))}>{saving?"Création…":existing?"Ouvrir le conducteur":"Enregistrer le conducteur"}</button>
      </div>
    </fieldset>
  </form>
}
