// Références communes au répertoire, aux conducteurs et aux fiches de sujets.
// Grille indicative : https://www.tvplusafrique.com/programme-tv et /replay-emissions
export type Show = {
  id:string; name:string; description:string; aliases:string[];
  start?:string; minutes?:number; schedule?:"week"|"sunday"; archive?:boolean; version?:string;
};
export const SHOWS:readonly Show[]=[
  {id:"mid-info",name:"Mid’Info",description:"Information",start:"12:00",minutes:180,schedule:"week",aliases:["Mid'Info de la semaine","Mid Infos"]},
  {id:"parlons-en",name:"Parlons-en",description:"Débat citoyen",start:"17:00",minutes:120,schedule:"week",aliases:[]},
  {id:"120-minutes",name:"120 Minutes d’infos",description:"Actualité",start:"19:50",minutes:120,schedule:"week",aliases:["Cent Vingt Minutes d'Infos","120 Minutes","120"]},
  {id:"actu",name:"Restez avec l’actu",description:"Actualité du soir",start:"22:00",minutes:120,schedule:"week",aliases:["Restez avec l'Actu du Soir","Restons avec l’actu"]},
  {id:"12-45",name:"Le 12’45",description:"Journal",start:"12:45",minutes:45,schedule:"sunday",aliases:["12’45","12h45","Le 12h45"]},
  {id:"empreinte",name:"Empreinte",description:"Magazine",start:"15:30",minutes:60,schedule:"sunday",aliases:[]},
  {id:"chez-vous",name:"On vient chez vous",description:"Proximité et terrain",start:"17:00",minutes:90,schedule:"sunday",aliases:[]},
  {id:"sport-plus",name:"Sport+",description:"Sport",aliases:["Sport Plus"]},
  {id:"direct",name:"Le Direct de l’Info",description:"Direct",aliases:["Le Direct de l'Infos"]},
  {id:"week",name:"Info du Week",description:"Information",aliases:[],archive:true},
  {id:"coeur",name:"À cœur ouvert du samedi",description:"Entretien",aliases:[],archive:true},
  {id:"afrique",name:"Le Débat d’Afrique",description:"Débat",aliases:[],archive:true},
  {id:"soir",name:"Le Débat du Soir",description:"Débat",aliases:[],archive:true}
];
export function period(show:Show){
  return show.schedule ? (show.schedule==="week"?"Lun. au sam.":"Dimanche")+" · "+show.start+" · "+show.minutes+" min" :
    show.archive?"Catalogue historique · horaire à confirmer":"Horaire à définir";
}
export const normalizeShow=(text:string)=>text.toLowerCase().replace(/œ/g,"oe").normalize("NFD").replace(/[^a-z0-9]/g,"");
export function findShow(name:string,catalog:readonly Show[]=SHOWS){
  const key=normalizeShow(name.split(" · ")[0]);
  return catalog.find(s=>[s.name,...s.aliases].some(alias=>normalizeShow(alias)===key));
}
export function timeSlot(start:string,minutes:number){
  if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(start)||!Number.isInteger(minutes)||minutes<1||minutes>1440)return null;
  const [h,m]=start.split(":").map(Number);
  const end=h*60+m+minutes;
  return start+"–"+String(Math.floor(end/60)%24).padStart(2,"0")+":"+String(end%60).padStart(2,"0")+(end>=1440?" (+1 j)":"");
}
export function plannedSeconds(name:string){
  const times=name.split(" · ")[1]?.match(/^(\d\d):(\d\d)–(\d\d):(\d\d)(?: \(\+1 j\))?$/);
  if(!times)return null;
  const delta=(Number(times[3])-Number(times[1]))*60+Number(times[4])-Number(times[2]);
  return (delta>0?delta:delta+1440)*60;
}
export function editionName(show:string,start:string,minutes:number,subtitle:string){
  const slot=timeSlot(start,minutes);
  return slot?[show.trim(),slot,subtitle.trim()].filter(Boolean).join(" · "):"";
}
