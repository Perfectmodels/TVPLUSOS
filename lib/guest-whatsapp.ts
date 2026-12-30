export function whatsappNumber(input:string){
 const raw=input.replace(/[\s().-]/g,"");
 if(/^0?\d{8}$/.test(raw)&&!raw.startsWith("00"))return "241"+raw.slice(-8);
 const digits=raw.replace(/^(\+|00)/,"").replace(/^2410(\d{8})$/,"241$1");
 return /^[1-9]\d{7,14}$/.test(digits)&&(!digits.startsWith("241")||digits.length===11)?digits:"";
}
export function invitationText(show:string,date:string,whatsapp=false){
 const parts=(show||"").split(/\s*·\s*/);
 const title=parts[0].trim();
 const slot=parts.slice(1).map(part=>part.match(/^(\d{1,2}):(\d{2})\s*[–—-]\s*(\d{1,2}):(\d{2})$/)).find(Boolean);
 const hour=(h:string,m:string)=>Number(h)+" h"+(m==="00"?"":" "+m);
 const time=slot?", de "+hour(slot[1],slot[2])+" à "+hour(slot[3],slot[4]):"";
 const day=new Date(date+"T12:00:00+01:00").toLocaleDateString("fr-FR",{dateStyle:"full",timeZone:"Africa/Libreville"});
 const mark=whatsapp?"*":"";
 const programme=title?"l’émission "+mark+"« "+title+" »"+mark:"une émission de TV+ Afrique";
 return "Nous avons le plaisir de vous inviter à participer à "+programme+" le "+day+time+".";
}
export function bookingMessage(guest:{name:string;show_name:string;air_date:string},link:string,info:{topics:string;presenter:string;arrival:string;location:string;contact:string}){
 const themes=info.topics.split("\n").map(v=>v.trim()).filter(Boolean);
 const details=[info.presenter.trim()&&"Présentation — "+info.presenter.trim(),info.arrival&&"Arrivée souhaitée à "+info.arrival.replace(":"," h "),info.location.trim()&&"Lieu — "+info.location.trim(),info.contact.trim()&&"Contact production — "+info.contact.trim()].filter(Boolean);
 return ["*TV+ Afrique | Invitation plateau*","","Bonjour "+guest.name+",","",invitationText(guest.show_name,guest.air_date,true),"","*Au programme*",...themes.map(t=>"• "+t),"",...(details.length?[...details,""]:[]),"Merci de confirmer votre disponibilité via ce lien personnel.",link,"","Le jour de l’émission, ouvrez ce même lien pour télécharger votre QR code d’accès au plateau. Présentez-le à l’accueil et conservez-le jusqu’au passage en plateau.","","Ce lien et ce QR code sont personnels. Merci de ne pas les partager.","","La production de TV+ Afrique"].join("\n");
}

export function editionTopics(theme:string,rows:{title:string;block_title:string|null;subject_type:string}[]){
 const topics=new Map<string,string>();
 function add(raw:string){
   const text=raw.replace(/^\[[^\]]+\]\s*/,"").replace(/^th[èe]m(?:e|atique)\s*\d*\s*[:–-]\s*/i,"").replace(/\s+/g," ").trim();
   if(!text||/^(?:th[èe]m(?:e|atique)|plateau|interview|débat|partie|sujet|ouverture|synthèse|transition|publicité|conclusion|générique|relance|duplex|à définir)\s*\d*$/i.test(text))return;
   topics.set(text.toLocaleLowerCase("fr"),text);
 }
 theme.split(/[;\n]/).forEach(add);
 const blocks=new Set<string>();
 for(const row of rows){
   const block=(row.block_title||"").trim();
   if(!/^th[èe]m(?:e|atique)\b/i.test(block)||blocks.has(block))continue;
   if(!/^th[èe]m(?:e|atique)\s*\d*\s*[:–-]?$/i.test(block)){add(block);blocks.add(block);continue}
   if(!["plateau","interview","reportage","duplex","chronique"].includes(row.subject_type)||/^\[(Conclusion|Questions du public|Annonce|Transition|Que retenir)/i.test(row.title))continue;
   const before=topics.size;add(row.title);if(topics.size>before)blocks.add(block);
 }
 if(!topics.size)for(const row of rows)if(/^(?:\[(?:Débat|Interview|Table ronde|Face-à-face)\]|[^[])/i.test(row.title)&&["plateau","interview"].includes(row.subject_type))add(row.title);
 return [...topics.values()].join("\n");
}

export const GUEST_STUDIO_LOCATION="Locaux TV+ Afrique — immeuble Air France";
export function guestArrival(start:string,date:string){
 const value=(start||"").slice(0,5);
 if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(value))return "";
 const [h,m]=value.split(":").map(Number);
 const previous=h===0,clock=String((h+23)%24).padStart(2,"0")+":"+String(m).padStart(2,"0");
 if(!previous)return clock;
 const d=new Date(date+"T12:00:00+01:00");
 if(!Number.isFinite(d.getTime()))return clock+" (la veille)";
 d.setTime(d.getTime()-86400000);
 return clock+" (la veille, "+d.toLocaleDateString("fr-FR",{timeZone:"Africa/Libreville"})+")";
}
