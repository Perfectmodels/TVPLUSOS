import { findShow, normalizeShow, SHOWS, type Show } from "./show-catalog";
import { cleanTitle, readKind } from "./rundown";
import type { SubjectType } from "./production";

export type Edition = {id:string;name:string;air_date:string;show_id?:string|null};
export type Sequence = {id:string;conductor_id:string;title:string;angle:string;subject_type:SubjectType;jri_id:string|null;responsible_member_id?:string|null;responsible_name?:string;workflow_state:string;broadcast_at:string|null;duration_seconds:number;actual_started_at:string|null;actual_ended_at:string|null;actual_duration_seconds:number|null;position:number;block_id?:string|null;block_title?:string};
export type GuestVisit = {id:string;name:string;show_name:string;air_date:string;stage:string};
export type Reporter = {id:string;nom:string;role_metier:string|null;role_metiers:string[]|null};
export type WorkItem = {id:string;title:string;assigned_to:string|null;conductor_id:string|null;stage:string;work_date:string;published_at:string|null};
export type StageEvent = {item_id:string;stage:string;occurred_at:string};
export type OperationsData = {shows?:Show[];personnel?:{id:string;nom:string;role:string;fonctions_metier:string[];sujets_historiques:number|null}[];editions:Edition[];sequences:Sequence[];guests:GuestVisit[];reporters:Reporter[];work:WorkItem[];events:StageEvent[];workUnavailable:boolean};
export const showKey=(name:string,catalog:readonly Show[]=SHOWS)=>findShow(name,catalog)?.id ?? "custom-"+normalizeShow(name.split(" · ")[0]);
export const showLabel=(name:string,catalog:readonly Show[]=SHOWS)=>findShow(name,catalog)?.name ?? name.split(" · ")[0];
export function isReport(s:Sequence){return s.subject_type==="reportage"&&readKind(s.title,s.subject_type)==="Reportage";}
export const responsibleId=(s:Sequence)=>s.responsible_member_id||s.jri_id;
export function reportTitle(s:Sequence){return cleanTitle(s.title,s.subject_type);}
export function isReporter(p:Reporter){return [p.role_metier,...(p.role_metiers??[])].some(r=>r==="journaliste"||r==="correspondant");}
export function durationBetween(events:StageEvent[],start:string,end:string){
  const a=events.find(e=>e.stage===start), b=events.find(e=>e.stage===end);
  if(!a||!b)return null;
  const d=Date.parse(b.occurred_at)-Date.parse(a.occurred_at);
  return Number.isFinite(d)&&d>=0?Math.round(d/60000):null;
}
export function groupOperations(data:OperationsData){
  const catalog=data.shows??SHOWS;
  const groups=new Map(catalog.map(show=>[show.id,{id:show.id,name:show.name,editions:[] as Edition[],sequences:[] as Sequence[],guests:[] as GuestVisit[]}]));
  const ensure=(name:string)=>{
    const id=showKey(name,catalog);
    if(!groups.has(id))groups.set(id,{id,name:showLabel(name,catalog),editions:[],sequences:[],guests:[]});
    return groups.get(id)!;
  };
  const editions=new Map(data.editions.map(e=>[e.id,e]));
  const editionGroup=(e:Edition)=>e.show_id&&groups.has(e.show_id)?groups.get(e.show_id)!:ensure(e.name);
  for(const e of data.editions)editionGroup(e).editions.push(e);
  for(const s of data.sequences){const e=editions.get(s.conductor_id);if(e)editionGroup(e).sequences.push(s);}
  for(const g of data.guests){if(g.show_name.trim())ensure(g.show_name).guests.push(g);}
  return [...groups.values()];
}
export function reporterRows(data:OperationsData){
  const profiles=new Map(data.reporters.map(p=>[p.id,p]));
  const staff=new Map((data.personnel??[]).map(p=>[p.id,p.nom]));
  const ids=new Set([...data.reporters.filter(isReporter).map(p=>p.id),...(data.personnel??[]).filter(p=>[p.role,...p.fonctions_metier].some(r=>r==="journaliste"||r==="correspondant")).map(p=>p.id)]);
  for(const s of data.sequences){const id=responsibleId(s);if(isReport(s)&&id)ids.add(id);}
  for(const w of data.work)if(w.assigned_to)ids.add(w.assigned_to);
  return [...ids].map(id=>{
    const reports=data.sequences.filter(s=>isReport(s)&&responsibleId(s)===id);
    const work=data.work.filter(w=>w.assigned_to===id).map(w=>({...w,minutes:durationBetween(data.events.filter(e=>e.item_id===w.id),"terrain","publication")}));
    const times=work.flatMap(w=>w.minutes===null?[]:[w.minutes]);
    return {id,name:staff.get(id)??profiles.get(id)?.nom??reports.find(s=>s.responsible_name)?.responsible_name??"Collaborateur non identifié",reports,work,average:times.length?Math.round(times.reduce((a,b)=>a+b,0)/times.length):null};
  }).sort((a,b)=>b.reports.length-a.reports.length||a.name.localeCompare(b.name,"fr"));
}
