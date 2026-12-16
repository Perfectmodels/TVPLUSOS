export const INCIDENT_TYPES = ["editorial","technique","antenne","securite","donnees","utilisateur","integration","connectivite","autre"] as const;
export const SEVERITIES = ["faible","normale","importante","urgente","critique"] as const;
export const INCIDENT_STATUSES = ["signale","qualifie","assigne","en_cours","resolu","clos","reouvert"] as const;
export type IncidentStatus = typeof INCIDENT_STATUSES[number];
export const INCIDENT_TRANSITIONS: Record<IncidentStatus,readonly IncidentStatus[]> = {
 signale:["qualifie"],qualifie:["assigne"],assigne:["en_cours"],en_cours:["resolu"],resolu:["clos","reouvert"],clos:["reouvert"],reouvert:["qualifie"]
};
export const SHIFTS = [{key:"matin",label:"Matin · 05h–11h"},{key:"midi",label:"Midi · 11h–16h"},{key:"apres_midi",label:"Après-midi · 16h–20h"},{key:"soir",label:"Soir · 20h–00h30"}] as const;
export const isDate = (v:unknown):v is string => typeof v==="string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(v+"T00:00:00Z")) && new Date(v+"T00:00:00Z").toISOString().slice(0,10)===v;
export const isUuid = (v:unknown):v is string => typeof v==="string" && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(v);
export const isRecord = (v:unknown):v is Record<string,unknown> => !!v && typeof v==="object" && !Array.isArray(v);
export function isMember<T extends string>(values:readonly T[],v:unknown):v is T {return typeof v==="string" && values.some(x=>x===v)}
export function canTransitionIncident(from:unknown,to:unknown,resolution:unknown){
 return isMember(INCIDENT_STATUSES,from)&&isMember(INCIDENT_STATUSES,to)&&INCIDENT_TRANSITIONS[from].includes(to)&&(!["resolu","clos"].includes(to)||(typeof resolution==="string"&&resolution.trim().length>0));
}
export const isSensitiveIncident=(type:unknown)=>type==="securite"||type==="donnees";
export function nextShift(key:string){const i=SHIFTS.findIndex(s=>s.key===key);return i<0?null:SHIFTS[(i+1)%SHIFTS.length].key;}
