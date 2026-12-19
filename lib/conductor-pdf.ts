import "server-only";
type Header={edition_theme?:string;name:string;air_date:string;planned_start?:string|null;planned_duration_seconds?:number|null;presenter_name?:string;workflow_state?:string;opening_text?:string;closing_text?:string};
type Sequence={title:string;subject_type:string;duration_seconds:number;workflow_state:string;jri_name?:string|null;angle?:string;script?:string;guest_names?:string[];studio_notes?:string;actual_duration_seconds?:number|null};
import {documentPdf} from "./aos-pdf"
const hms=(sec:number)=>[Math.floor(sec/3600),Math.floor(sec/60)%60,sec%60].map(v=>String(Math.floor(v)).padStart(2,"0")).join(":")
const label=(v?:string)=>v?.replace(/_/g," ")||""
export function conductorPdf(h:Header,rows:Sequence[]){
 const date=h.air_date.split("-").reverse().join("/")
 const pdf=documentPdf("CONDUCTEUR",date)
 const clock=h.planned_start?.split(":").map(Number)??[]
 const base=clock.length>=2?clock[0]*3600+clock[1]*60+(clock[2]||0):null
 const time=(s:number)=>base===null?"+"+hms(s):hms((base+s)%86400)
 let total=0
 const plan=rows.map((r,i)=>{
  const d=Math.max(0,Number(r.duration_seconds)||0),start=time(total)
  total+=d
  return [String(i+1).padStart(2,"0"),start,time(total),hms(d),[r.title,label(r.subject_type),r.jri_name].filter(Boolean).join("\n")]
 })
 pdf.heading(h.name)
 pdf.field("THÈME",h.edition_theme)
 pdf.field("PRÉSENTATION",[h.presenter_name||"À préciser",label(h.workflow_state)].filter(Boolean).join("   /   "))
 const target=h.planned_duration_seconds
 const delta=total-(target??total)
 pdf.table(["Séquences","Durée prévue","Cumul","Écart"],[112,145,135,135],[[String(rows.length),target==null?"":hms(target),hms(total),target==null?"":(delta>0?"+":delta<0?"-":"")+hms(Math.abs(delta))]])
 if(plan.length)pdf.table(["N°",base===null?"Repère":"Début","Fin","Durée","Sujet / format / responsable"],[38,80,80,76,253],plan)
 else pdf.field("DÉROULÉ","Aucune séquence enregistrée.")
 if(rows.length||h.opening_text||h.closing_text){
  pdf.start();pdf.heading("Textes et consignes")
  pdf.field("OUVERTURE",h.opening_text)
  rows.forEach((r,i)=>{
   pdf.reserve(105)
   pdf.heading(plan[i][0]+"   "+r.title)
   pdf.field("SÉQUENCE",[plan[i][1]+" - "+plan[i][2],label(r.subject_type),label(r.workflow_state),r.jri_name].filter(Boolean).join("   /   "))
   pdf.field("INTERVENANTS",r.guest_names?.join(", "))
   pdf.field("ANGLE",r.angle);pdf.field("TEXTE PRÉSENTATEUR",r.script)
   pdf.field("NOTES DE RÉGIE",r.studio_notes)
   if(r.actual_duration_seconds!=null)pdf.field("DURÉE RÉELLE",hms(r.actual_duration_seconds))
  })
  pdf.field("CONCLUSION",h.closing_text)
 }
 return pdf.finish()
}
