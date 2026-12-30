import {isKind,requiresResponsible,sequenceFields,type Line} from "@/lib/rundown";

const record=(v:unknown):v is Record<string,unknown>=>Boolean(v&&typeof v==="object"&&!Array.isArray(v));
const text=(v:unknown,max:number)=>typeof v==="string"?v.trim().slice(0,max):"";
export function readAiDraft(value:unknown,target:number):Line[]{
 if(!record(value)||!Array.isArray(value.sequences)||value.sequences.length<3||value.sequences.length>40||!Number.isInteger(target)||target<60||target>86400)throw Error("Le modèle n’a pas retourné un conducteur exploitable.");
 let lastBlock="",blockId="";
 const rows=value.sequences.map((v:unknown):Line=>{
  if(!record(v)||!isKind(v.kind)||typeof v.seconds!=="number"||!Number.isInteger(v.seconds)||v.seconds<1||v.seconds>86400||!text(v.title,158))throw Error("Une séquence générée est invalide.");
  const blockTitle=text(v.block,120)||"Déroulé général";
  if(lastBlock!==blockTitle){blockId=crypto.randomUUID();lastBlock=blockTitle}
  const fields=sequenceFields(v.kind);
  if(fields.scriptLabel&&!["Autre","Transition"].includes(v.kind)&&!text(v.script,12000))throw Error("Le texte présentateur manque pour : "+text(v.title,158));
  return {blockId,blockTitle,kind:v.kind,title:text(v.title,158),seconds:v.seconds,summary:fields.summaryLabel?text(v.summary,1000):"",script:fields.scriptLabel?text(v.script,12000):"",guests:"",notes:"",speakerIds:[]};
 });
 if(!rows.some(r=>r.kind==="Ouverture")||!rows.some(r=>r.kind==="Conclusion")||!rows.some(r=>!["Générique","Ouverture","Conclusion","Publicité","Annonce"].includes(r.kind)))throw Error("Le brouillon ne contient pas toutes les parties d’une émission.");
 // Preserve short transition slots, scale content slots proportionally, distribute the remainder.
 const fixed=rows.map(r=>["Générique","Ouverture","Conclusion","Titres","Lancement","Publicité","Annonce"].includes(r.kind));
 let flexible=rows.map((_,i)=>i).filter(i=>!fixed[i]);
 let budget=target-rows.reduce((sum,r,i)=>sum+(fixed[i]?r.seconds:0),0);
 if(budget<flexible.length||!flexible.length){flexible=rows.map((_,i)=>i);budget=target;}
 if(budget<flexible.length)throw Error("Le créneau est trop court.");
 const weight=flexible.reduce((sum,i)=>sum+rows[i].seconds,0), available=budget-flexible.length;
 const portions=flexible.map(i=>({i,exact:available*rows[i].seconds/weight}));
 let remainder=available;
 for(const p of portions){const whole=Math.floor(p.exact);rows[p.i].seconds=1+whole;remainder-=whole;}
 portions.sort((a,b)=>(b.exact-Math.floor(b.exact))-(a.exact-Math.floor(a.exact))||a.i-b.i);
 for(let j=0;j<remainder;j++)rows[portions[j].i].seconds++;
 if(rows.reduce((sum,r)=>sum+r.seconds,0)!==target)throw Error("Le calibrage de la durée a échoué.");
 return rows;
}
export function pendingAssignments(rows:Line[]){
 return rows.filter(r=>requiresResponsible(r.kind)&&!r.responsibleMemberId||r.kind==="Débat"&&(!r.speakerIds||r.speakerIds.length<2||r.speakerIds.length>4||new Set(r.speakerIds).size!==r.speakerIds.length)).length;
}
