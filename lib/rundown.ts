import type {SubjectType} from "./production";

// Le type métier détaillé reste lisible dans les exports et les anciennes vues.
export const kinds = [
  ["Ouverture","lancement",30],["Générique","lancement",15],["Titres","lancement",45],
  ["Sujet","reportage",120],["Reportage","reportage",120],["Interview","interview",300],
  ["Invité plateau","plateau",300],["Duplex","duplex",180],["Débat","plateau",600],
  ["Chronique","chronique",180],["Brève","reportage",30],["Météo","plateau",90],
  ["Agenda","plateau",60],["Alerte info","lancement",30],["Annonce","lancement",30],
  ["Publicité","lancement",60],["Conclusion","plateau",30],["Autre","plateau",60],
  ["Lancement","lancement",20],["Plateau","plateau",120],
  ["Table ronde","plateau",600],["Face-à-face","interview",420],
  ["Appel téléphonique","interview",180],["Témoignage","interview",120],
  ["Décryptage","chronique",180],["Questions du public","plateau",240],
  ["Que retenir ?","plateau",60],["Revue de presse","chronique",180],
  ["Micro-trottoir","reportage",90],["Transition","lancement",15]
] as const;
export type Kind=typeof kinds[number][0];
export type Line={kind:Kind;title:string;seconds:number;summary:string;guests:string;script:string;notes:string;blockId?:string;blockTitle?:string;responsibleMemberId?:string; speakerIds?:string[]};
export const requiresResponsible=(kind:Kind)=>kind==="Reportage"||kind==="Duplex";
export const isKind=(value:unknown):value is Kind=>kinds.some(k=>k[0]===value);
export function line(kind:Kind):Line{
  return {kind,title:"",seconds:kinds.find(k=>k[0]===kind)?.[2]??60,summary:"",guests:"",script:"",notes:""};
}
function validateLine(input:unknown,allowPending:boolean):input is Line{
  if(!input||typeof input!=="object")return false;
  const r=input as Line;
  return isKind(r.kind)&&Number.isInteger(r.seconds)&&r.seconds>=1&&r.seconds<=86400
    && (r.responsibleMemberId===undefined||typeof r.responsibleMemberId==="string")
    && (r.speakerIds===undefined||Array.isArray(r.speakerIds)&&r.speakerIds.every(x=>typeof x==="string")&&r.speakerIds.length<=4)
    && (allowPending||!requiresResponsible(r.kind)||Boolean(r.responsibleMemberId))
    && (r.kind!=="Débat"||(allowPending&&(!r.speakerIds||r.speakerIds.length===0))||Boolean(r.speakerIds&&r.speakerIds.length>=2&&new Set(r.speakerIds).size===r.speakerIds.length))
    && typeof r.title==="string"&&r.title.trim().length>0&&r.title.length<=158
    && typeof r.summary==="string"&&r.summary.length<=1000
    && typeof r.guests==="string"&&r.guests.length<=500
    && typeof r.script==="string"&&r.script.length<=12000
    && typeof r.notes==="string"&&r.notes.length<=4000
    && ((r.blockId===undefined&&r.blockTitle===undefined)||(typeof r.blockId==="string"&&/^[a-z0-9-]{1,64}$/i.test(r.blockId)&&typeof r.blockTitle==="string"&&r.blockTitle.trim().length>0&&r.blockTitle.length<=120));
}
export const validLine=(input:unknown):input is Line=>validateLine(input,false);
export const validDraftLine=(input:unknown):input is Line=>validateLine(input,true);
export function category(kind:Kind):SubjectType{return kinds.find(k=>k[0]===kind)?.[1]??"plateau"}
export function storedTitle(kind:Kind,title:string){
  return ["Reportage","Interview","Duplex","Chronique","Lancement","Plateau"].includes(kind)?title.trim():"["+kind+"] "+title.trim();
}
export function readKind(title:string,base:SubjectType):Kind{
  const label=title.match(/^\[([^\]]+)\] /)?.[1];
  if(isKind(label)&&category(label)===base)return label;
  return kinds.find(k=>k[0].toLowerCase()===base)?.[0]??"Plateau";
}
export function cleanTitle(title:string,base:SubjectType){
  const tag="["+readKind(title,base)+"] ";
  return title.startsWith(tag)?title.slice(tag.length):title;
}
export function stamp(seconds:number){
  return [Math.floor(seconds/3600)%24,Math.floor(seconds/60)%60,seconds%60].map(i=>String(i).padStart(2,"0")).join(":");
}
export function at(start:string,offset:number){
  if(!/^\d\d:\d\d$/.test(start))return "—";
  const [h,m]=start.split(":").map(Number);
  const t=h*3600+m*60+offset;
  return stamp(t)+(t>=86400?" +"+Math.floor(t/86400)+" j":"");
}
export function elapsed(seconds:number){return Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0")}
export function template(mode:string):Line[]{
  const list:Kind[]=mode==="Journal"?["Générique","Titres","Reportage","Duplex","Brève","Conclusion","Générique"]:
    mode==="Débat"?["Générique","Ouverture","Invité plateau","Débat","Publicité","Débat","Conclusion","Générique"]:
    ["Générique","Ouverture","Chronique","Interview","Reportage","Agenda","Conclusion","Générique"];
  return list.map((kind,i)=>({...line(kind),title:kind==="Générique"?(i?"Générique de fin":"Générique de début"):kind==="Débat"?"Partie "+(i===3?1:2):kind}));
}

// Only request the fields useful for the selected on-air sequence.
export function sequenceFields(kind:Kind):{titleLabel:string;summaryLabel?:string;scriptLabel?:string}{
 switch(kind){
  case "Générique":return {titleLabel:"Nom du générique"};
  case "Publicité":return {titleLabel:"Intitulé de la coupure publicitaire"};
  case "Reportage":return {titleLabel:"Titre du reportage",summaryLabel:"Angle du reportage",scriptLabel:"Lancement présentateur"};
  case "Débat":return {titleLabel:"Thème du débat",summaryLabel:"Points à aborder",scriptLabel:"Introduction et questions"};
  case "Interview":return {titleLabel:"Sujet de l’interview",summaryLabel:"Angle de l’interview",scriptLabel:"Introduction et questions"};
  case "Duplex":return {titleLabel:"Sujet du duplex",summaryLabel:"Contexte du duplex",scriptLabel:"Lancement présentateur"};
  case "Sujet":return {titleLabel:"Titre du sujet",summaryLabel:"Résumé du sujet",scriptLabel:"Lancement présentateur"};
  case "Chronique":return {titleLabel:"Titre de la chronique",scriptLabel:"Texte de présentation"};
  case "Ouverture":case "Conclusion":case "Lancement":case "Titres":case "Annonce":case "Alerte info":case "Brève":case "Météo":case "Agenda":return {titleLabel:"Intitulé de la séquence",scriptLabel:"Texte à lire à l’antenne"};
  default:return {titleLabel:"Intitulé de la séquence",summaryLabel:"Résumé",scriptLabel:"Texte de présentation"};
 }
}

export const acceptsGuests=(kind:Kind)=>["Plateau","Invité plateau","Interview","Duplex","Chronique","Table ronde","Face-à-face","Appel téléphonique","Témoignage","Décryptage","Questions du public","Revue de presse"].includes(kind);
