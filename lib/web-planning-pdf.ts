import {documentPdf} from "./aos-pdf";
import {CHANNELS,RECEIPTS,DIFFUSIONS,stats,entryFor,channelsFor,type Slot,type Entries} from "./web-planning";
const formatted=(s:string)=>new Date(s+"T12:00:00+01:00").toLocaleDateString("fr-FR",{weekday:"long",day:"numeric",month:"long",year:"numeric",timeZone:"Africa/Libreville"});
export function webPlanningPdf(date:string,entries:Entries,observations:string,slots:Slot[],signature:string,version:string){
 const pdf=documentPdf("BILAN QUOTIDIEN WEB",date);const k=stats(entries,slots);
 pdf.heading("Planning quotidien de l’équipe Web");
 pdf.field("Date · Heure de Libreville",formatted(date));pdf.field("Vérifié par",signature);pdf.field("État du bilan",version);
 pdf.field("Synthèse",`${k.complete} / ${k.applicable} contenus entièrement diffusés (${k.rate} %). ${k.received} reçus, ${k.missing} non reçus, ${k.partial} partiellement publiés, ${k.blocked} bloqués, ${k.excluded} non applicables.`);
 pdf.table(["Canal","Prévus","Diffusés"],[275,110,140],k.channels.filter(c=>c.planned>0).map(c=>[c.label,String(c.planned),String(c.published)]));
 pdf.field("Observations générales",observations||"Aucune observation.");
 pdf.heading("Détail des 45 créneaux");
 pdf.table(["Heure","Objet / contenu","Responsable","Réception / diffusion","Observations"],[50,147,78,142,108],slots.map(s=>{
  const e=entryFor(entries,s);
  return [s.time,s.title+(e.content?"\n"+e.content:""),e.owner,RECEIPTS[e.receipt]+"\n"+channelsFor(s,e).map(c=>CHANNELS[c]+" : "+DIFFUSIONS[e.channels[c]?.status??"a_faire"]+(e.channels[c]?.publishedAt?" ("+new Date(e.channels[c]!.publishedAt!).toLocaleTimeString("fr-FR",{timeZone:"Africa/Libreville",hour:"2-digit",minute:"2-digit"})+")":"")).join("\n"),[e.note,...channelsFor(s,e).map(c=>[e.channels[c]?.note,e.channels[c]?.url].filter(Boolean).join(" · ")).filter(Boolean)].filter(Boolean).join("\n")||"—"]
 }));
 return pdf.finish();
}
