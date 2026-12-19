"use client";

import {SequenceGuests} from "./sequence-guests";
import {acceptsGuests} from "@/lib/rundown";
import {useState} from "react";
import {at,elapsed,isKind,kinds,line,template,sequenceFields,requiresResponsible,type Line} from "@/lib/rundown";
import css from "./sequence-composer.module.css";
import {AssignmentPicker} from "./assignment-picker";

export function SequenceComposer({rows,update,start,target,offset=0}:{
  rows:Line[];update:(next:Line[])=>void;start:string;target:number;offset?:number
}){
  const [expanded,expand]=useState(-1);
  const [drag,grab]=useState(-1);
  const [undo,remember]=useState<Line[]|null>(null);
  const total=rows.reduce((sum,item)=>sum+item.seconds,0);
  function change(i:number,patch:Partial<Line>){
    remember(null);
    update(rows.map((row,n)=>i===n?{...row,...patch}:row));
  }
  function replace(next:Line[]){
    remember(rows);expand(-1);update(next);
  }
  function move(i:number,j:number){
    if(i===j||i<0||j<0||i>=rows.length||j>=rows.length)return;
    const copy=rows.slice();
    copy.splice(j,0,...copy.splice(i,1));
    replace(copy);
  }
  let elapsedTime=0;
  return <section className={css.box} aria-label="Déroulé du conducteur">
    <div className={css.head}>
      <div><h3>Déroulé de l’émission</h3><small>{rows.length} séquence(s) · {elapsed(total)} programmées</small></div>
      {target>0&&<strong className={total>target?css.over:css.good}>{total>target?"Dépassement":"Disponible"} · {elapsed(Math.abs(target-total))}</strong>}
    </div>
    {target>0&&<progress aria-label="Durée programmée" max={target} value={Math.min(total,target)}/>}
    <div className={css.controls}>
      {!rows.length&&<><span>Partir d’un modèle</span>{["Journal","Magazine","Débat"].map(mode=><button key={mode} type="button" onClick={()=>replace(template(mode))}>{mode}</button>)}</>}
      {rows.length>0&&<><span>Durées en minutes et secondes · Horaires de Libreville</span>
      <button type="button" onClick={()=>replace([])}>Vider le brouillon</button></>}
      {undo&&<button type="button" onClick={()=>{update(undo);remember(null);expand(-1)}}>Annuler la dernière opération</button>}
    </div>
    {rows.map((r,i)=>{
      const fields=sequenceFields(r.kind);
      const begin=elapsedTime;
      elapsedTime+=r.seconds;
      return <div data-sequence-editor="" className={css.row} key={i} onDragOver={e=>{if(drag>=0)e.preventDefault()}}
        onDrop={e=>{if(drag>=0){e.preventDefault();move(drag,i);grab(-1)}}}>
        <div className={css.line}>
          <span draggable onDragStart={e=>{e.dataTransfer.setData("text/plain",String(i));grab(i)}} onDragEnd={()=>grab(-1)} title="Déplacer la séquence">⠿ {i+1}</span>
          <div className={css.time}>{at(start,offset+begin)}<small>{at(start,offset+elapsedTime)}</small></div>
          <select aria-label={"Type de séquence "+(i+1)} value={r.kind} onChange={e=>{
            const kind=e.target.value;
            if(isKind(kind))change(i,{kind,guests:acceptsGuests(kind)?r.guests:"",responsibleMemberId:requiresResponsible(kind)?r.responsibleMemberId:undefined,speakerIds:kind==="Débat"?r.speakerIds:[],seconds:r.seconds===line(r.kind).seconds?line(kind).seconds:r.seconds,title:r.title===r.kind?kind:r.title});
          }}>{kinds.map(([k])=><option key={k}>{k}</option>)}</select>
          <input required aria-label={"Titre de séquence "+(i+1)} maxLength={158} value={r.title} placeholder="Titre de la séquence" onChange={e=>change(i,{title:e.target.value})}/>
          <div className={css.duration}>
            <input aria-label={"Minutes "+(i+1)} type="number" min={0} max={1440} value={Math.floor(r.seconds/60)} onChange={e=>change(i,{seconds:Math.floor(Math.max(0,Number(e.target.value)))*60+r.seconds%60})}/>
            <span>:</span>
            <input aria-label={"Secondes "+(i+1)} type="number" min={0} max={59} value={r.seconds%60} onChange={e=>change(i,{seconds:Math.floor(r.seconds/60)*60+Math.min(59,Math.max(0,Math.floor(Number(e.target.value))))})}/>
          </div>
          <div className={css.actions}>
            <button type="button" disabled={!i} aria-label="Monter" onClick={()=>move(i,i-1)}>↑</button>
            <button type="button" disabled={i===rows.length-1} aria-label="Descendre" onClick={()=>move(i,i+1)}>↓</button>
            <button type="button" aria-expanded={expanded===i} onClick={()=>expand(expanded===i?-1:i)}>Détails</button>
            <button type="button" aria-label="Retirer la séquence" onClick={()=>replace(rows.filter((_,n)=>n!==i))}>×</button>
          </div>
        </div>
        {(!r.seconds||r.seconds>86400)&&<small className={css.over}>Durée attendue entre 1 seconde et 24 heures.</small>}
        {acceptsGuests(r.kind)&&<SequenceGuests value={r.guests} onChange={guests=>change(i,{guests})}/>}
        {(requiresResponsible(r.kind)||r.kind==="Débat")&&<AssignmentPicker key={i+"-"+r.kind} kind={r.kind} staffId={r.responsibleMemberId??""} speakerIds={r.speakerIds??[]} onStaff={responsibleMemberId=>change(i,{responsibleMemberId})} onSpeakers={speakerIds=>change(i,{speakerIds})}/>}
        {fields.scriptLabel&&<label className="block px-2 pb-2 text-sm font-semibold text-navy">Texte du présentateur (facultatif)<textarea aria-label={"Texte du présentateur, séquence "+(i+1)} className="mt-1 block w-full resize-y rounded-lg border border-slate-300 p-3 text-base font-normal" rows={3} maxLength={12000} value={r.script} placeholder="Écrivez ou collez le texte ici…" onChange={e=>change(i,{script:e.target.value})}/></label>}
        {expanded===i&&<div className={css.details}>
          {fields.summaryLabel&&<label>{fields.summaryLabel}<input maxLength={1000} value={r.summary} onChange={e=>change(i,{summary:e.target.value})}/></label>}
          
          <button type="button" disabled={rows.length>=100} onClick={()=>replace([...rows.slice(0,i+1),line("Reportage"),...rows.slice(i+1)])}>Insérer après</button>
          <button type="button" disabled={rows.length>=100} onClick={()=>replace([...rows.slice(0,i+1),{...r},...rows.slice(i+1)])}>Dupliquer</button>
        </div>}
      </div>
    })}
    <div className={css.controls}>
      <button type="button" disabled={rows.length>=100} onClick={()=>replace([...rows,line("Reportage")])}>+ Ajouter une séquence</button>
      {rows.length>0&&<small>Fin prévue · {at(start,offset+total)}</small>}
    </div>
    {!rows.length&&<small>Vous pouvez aussi créer une édition vide et compléter son déroulé ensuite.</small>}
  </section>
}
