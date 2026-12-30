/** The printed TV+ Web schedule reproduced as a versioned template. Times are Libreville local time. */
export const WEB_PLAN_VERSION = 1;
export const CHANNELS = {facebook:"Facebook",tiktok:"TikTok",youtube:"YouTube",site:"Site",tv:"TV",whatsapp_digital:"WhatsApp Digital/Web",whatsapp_channel:"Chaîne WhatsApp",whatsapp_status:"Statut WhatsApp",instagram:"Instagram",x:"X"} as const;
export type Channel = keyof typeof CHANNELS;
export type Slot = {id:number;time:string;title:string;channels:Channel[];owner:string;client:boolean};
const P="M. Pamphil", M="Manon", N="Noemi", E="Équipe digitale", A="Adrama";
const F:Channel[]=["facebook"], FT:Channel[]=["facebook","tiktok"], FV:Channel[]=["facebook","tv"], SF:Channel[]=["site","facebook"], Y:Channel[]=["youtube"];
const schedule: [string,string,Channel[],string,boolean?][] = [
["07:30","Article",F,P],["08:00","Article",F,P],["08:15","Extraits de 15 min des émissions de la veille (playlist et miniature)",Y,E],
["08:30","Article",F,P],["09:00","Article",F,P],["09:15","Restez avec l’actu · Replay en ligne et pastille",SF,E],
["09:30","Reel",FT,N],["09:45","Article",F,P],["09:45","Article",F,M],["10:00","Mid Infos · Teaser vidéo et pastille",FV,N],
["10:15","Publication client",F,E,true],["10:30","Reportage de la veille avec habillage",FT,E],["10:45","Article",F,M],["11:00","Reel",FT,N],
["11:30","Cut de l’émission de la veille",FT,E],["11:45","Article",F,P],["12:00","Mid Infos · Pastille avec le lien du direct",F,E],
["12:30","Mid Infos · Pastille QR code pour poser des questions en direct",F,E],["12:45","Article",F,M],["13:00","Reel",FT,N],
["13:15","Article",F,M],["13:30","Reportage",FT,E],["13:45","Publication client",F,E,true],["14:00","Cut de l’émission de la veille",FT,E],
["14:30","Cut de l’émission de la veille",FT,E],["14:45","Article",F,P],["15:00","Parlons-en · Teaser vidéo et pastille",FV,E],
["15:15","Mid Infos · Replay en ligne et pastille avec le lien",SF,E],["15:30","Publication des Reels de la journée",Y,E],["15:45","Article",F,P],
["16:00","Reel présenté",FT,A],["16:00","Publication client",F,E,true],["16:30","Article",F,P],["17:00","Cut de l’émission de la veille",FT,E],
["17:15","Parlons-en · Pastille avec le lien du direct",F,E],["18:00","Article",F,P],["18:30","120 Minutes d’infos · Teaser vidéo et pastille",FV,E],
["19:00","Cut de l’émission de la veille",FT,E],["19:15","Parlons-en · Pastille pour retrouver le replay",F,E],["19:30","Cut de l’émission de la veille",FT,E],
["20:00","Cut de l’émission de la veille",FT,E],["20:15","Restez avec l’actu · Teaser vidéo et pastille",FV,E],
["20:30","Cut de l’émission de la veille",FT,E],["21:00","Émission de la veille",FT,E],["22:15","120 Minutes d’infos · Replay en ligne et pastille avec le lien",SF,E],
];
export const WEB_SLOTS:Slot[]=schedule.map(([time,title,channels,owner,client],i)=>({id:i+1,time,title,channels,owner,client:!!client}));
export const RECEIPTS={attendu:"En attente",recu:"Reçu",non_recu:"Non reçu",non_applicable:"Non applicable"} as const;
export const DIFFUSIONS={a_faire:"À diffuser",publie:"Publié / diffusé",non_diffuse:"Non diffusé",non_applicable:"Non applicable"} as const;
export type Receipt=keyof typeof RECEIPTS;
export type Diffusion=keyof typeof DIFFUSIONS;
export type ChannelState={status:Diffusion;url:string;note:string;publishedAt?:string};
export type Entry={content:string;owner:string;ownerId?:string;ownerMemberId?:string;receipt:Receipt;note:string;channels:Partial<Record<Channel,ChannelState>>};
export type Entries=Record<string,Entry>;
export type Plan={date:string;revision:number;entries:Entries;observations:string;updated_at:string|null;updated_by_name:string|null};
export type Report={id:string;date:string;revision:number;entries:Entries;observations:string;submitted_at:string;submitted_by_name:string;slots:Slot[]};
export const blankChannel=():ChannelState=>({status:"a_faire",url:"",note:""});
export const blankEntry=(slot:Slot):Entry=>({content:"",owner:slot.owner,receipt:"attendu",note:"",channels:Object.fromEntries(slot.channels.map(c=>[c,blankChannel()]))});
export const entryFor=(entries:Entries,slot:Slot)=>entries[String(slot.id)]??blankEntry(slot);
export function localDate(now=new Date()){return new Intl.DateTimeFormat("en-CA",{timeZone:"Africa/Libreville",year:"numeric",month:"2-digit",day:"2-digit"}).format(now);}
export function validDate(v:unknown):v is string {
 return typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+"T00:00:00Z"))&&new Date(v+"T00:00:00Z").toISOString().slice(0,10)===v;
}
export function channelsFor(slot:Slot,entry:Entry):Channel[]{return Array.from(new Set([...slot.channels,...Object.keys(entry.channels).filter(c=>Object.hasOwn(CHANNELS,c)) as Channel[]]));}
export function slotStatus(slot:Slot,entry:Entry) {
 const states=channelsFor(slot,entry).map(c=>entry.channels[c]?.status??"a_faire");
 if(entry.receipt==="non_applicable"||states.every(v=>v==="non_applicable"))return "Non applicable";
 const required=states.filter(v=>v!=="non_applicable");
 const complete=required.filter(v=>v==="publie").length;
 if(required.length&&complete===required.length)return "Publié";
 if(complete)return "Partiel";
 if(entry.receipt==="non_recu"||states.includes("non_diffuse"))return "Bloqué";
 if(entry.receipt==="recu")return "Reçu";
 return "En attente";
}
export function stats(entries:Entries,slots=WEB_SLOTS){
 const total=slots.length;
 const items=slots.map(s=>[s,entryFor(entries,s)] as const);
 const complete=items.filter(([s,e])=>slotStatus(s,e)==="Publié").length;
 const excluded=items.filter(([s,e])=>slotStatus(s,e)==="Non applicable").length;
 const received=items.filter(([,e])=>e.receipt==="recu").length;
 const missing=items.filter(([,e])=>e.receipt==="non_recu").length;
 const partial=items.filter(([s,e])=>slotStatus(s,e)==="Partiel").length;
 const blocked=items.filter(([s,e])=>slotStatus(s,e)==="Bloqué").length;
 const applicable=total-excluded; const remaining=applicable-complete;
 const channels=Object.entries(CHANNELS).map(([key,label])=>{const channel=key as Channel;const relevant=items.filter(([s,e])=>channelsFor(s,e).includes(channel)&&e.receipt!=="non_applicable"&&e.channels[channel]?.status!=="non_applicable");return {label,planned:relevant.length,published:relevant.filter(([,e])=>e.channels[channel]?.status==="publie").length}});
 return {total,complete,excluded,received,missing,partial,blocked,applicable,remaining,rate:applicable?Math.round(complete/applicable*100):0,channels};
}
function record(x:unknown):x is Record<string,unknown>{return !!x&&typeof x==="object"&&!Array.isArray(x)}
function str(x:unknown,max:number):x is string{return typeof x==="string"&&x.length<=max}
function urlOK(x:string){if(!x)return true;try{return ["https:","http:"].includes(new URL(x).protocol)}catch{return false}}
/** Strictly validate client data; scheduled slots remain defined by the official template. */
export function validateEntries(value:unknown):Entries|null{
 if(!record(value))return null;const out:Entries={};
 for(const [key,row] of Object.entries(value)){
  const slot=WEB_SLOTS.find(s=>String(s.id)===key);
  if(!slot||!record(row)||!str(row.content,300)||!str(row.owner,120)||!row.owner.trim()||!str(row.note,1600)||typeof row.receipt!=="string"||!Object.hasOwn(RECEIPTS,row.receipt)||!record(row.channels))return null;
  const channels:Entry["channels"]={};
  for(const c of Array.from(new Set([...slot.channels,...Object.keys(row.channels)]))){
   if(!Object.hasOwn(CHANNELS,c))return null;
   const val=row.channels[c];if(!record(val)||typeof val.status!=="string"||!Object.hasOwn(DIFFUSIONS,val.status)||!str(val.url,2048)||!urlOK(val.url)||!str(val.note,600))return null;
   if(val.status==="publie"&&row.receipt!=="recu")return null;
   if(val.publishedAt!==undefined&&(!str(val.publishedAt,40)||!Number.isFinite(Date.parse(val.publishedAt))))return null;
   channels[c as Channel]={status:val.status as Diffusion,url:val.url.trim(),note:val.note.trim(),...(val.status==="publie"&&typeof val.publishedAt==="string"?{publishedAt:val.publishedAt}:{})};
  }
  if(row.ownerMemberId!==undefined&&(typeof row.ownerMemberId!=="string"||! /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(row.ownerMemberId)))return null;
  if(row.ownerId!==undefined&&(typeof row.ownerId!=="string"||! /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(row.ownerId)))return null;
  out[key]={content:row.content.trim(),owner:row.owner.trim(),...(typeof row.ownerId==="string"?{ownerId:row.ownerId}:{}),...(typeof row.ownerMemberId==="string"?{ownerMemberId:row.ownerMemberId}:{}),receipt:row.receipt as Receipt,note:row.note.trim(),channels};
 }return out;
}
export function reportIssues(entries:Entries){
 return WEB_SLOTS.filter(s=>{const e=entryFor(entries,s);return ((e.receipt==="non_recu"||e.receipt==="non_applicable")&&!e.note.trim())||channelsFor(s,e).some(c=>{const v=e.channels[c];return (v?.status==="non_diffuse"||v?.status==="non_applicable")&&!v.note.trim()&&!e.note.trim()})}).map(s=>s.id)
}

/** Collaborators may change execution fields only for tasks explicitly assigned to their account. */
export function canEditWebEntry(slot:Slot,entries:Entries,userId:string,supervisor:boolean){return supervisor||entryFor(entries,slot).ownerId===userId;}
export function validWebChanges(previous:Entries,next:Entries,userId:string,supervisor:boolean){
 if(supervisor)return true;
 return WEB_SLOTS.every(slot=>{const old=entryFor(previous,slot),updated=entryFor(next,slot);
  const stable=(e:Entry)=>JSON.stringify([e.content,e.owner,e.ownerId??null,e.ownerMemberId??null,e.receipt,e.note,Object.entries(e.channels).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>[k,v.status,v.url,v.note,v.publishedAt??null])]);
  if(stable(old)===stable(updated))return true;
  return old.ownerId===userId&&updated.ownerId===old.ownerId&&updated.ownerMemberId===old.ownerMemberId&&updated.owner===old.owner;
 });
}
