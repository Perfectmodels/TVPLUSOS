import {line,type Kind,type Line} from "./rundown";
import type {Show} from "./show-catalog";
type Row=readonly [Kind,string,number];
type Block={title:string;rows:Row[]};
export type ShowTemplate={label:string;source:string;historical:boolean;minutes:number;themeCount:number;blocks:Block[]};
const block=(title:string,...rows:Row[]):Block=>({title,rows});
const open=(mins:number):Block=>block("Ouverture",["Générique","Générique d’ouverture",30],["Ouverture","Accueil et salutations",90],["Titres","Titres et annonce des thèmes",mins*60-120]);
const close=(mins:number):Block=>block("Clôture",["Conclusion","Synthèse et remerciements",mins*60-30],["Générique","Générique de fin",30]);
const dossier=(n:number,mins:number):Block=>block("Thématique "+n,["Lancement","Introduction — {{"+n+"}}",120],["Reportage","Reportage — {{"+n+"}}",180],["Duplex","Éclairage du terrain — {{"+n+"}}",420],["Débat","Décryptage en plateau — {{"+n+"}}",mins*60-120-180-420-300-180],["Conclusion","Que retenir ? — {{"+n+"}}",300],["Duplex","Retour terrain — {{"+n+"}}",180]);
const pause=(n:number,seconds:number)=>block("Transition "+n,["Publicité","Pause et transition",seconds]);
const subject=(n:number,seconds=120):Row=>["Reportage","Reportage "+n+" — titre à préciser",seconds];
const journal=(n:number):Block=>block("Actualité et reportages",...Array.from({length:n},(_,i)=>subject(i+1,180)));
const debate=(name:string,mins:number):ShowTemplate=>({label:name,source:"Proposition éditoriale à valider",historical:false,minutes:mins,themeCount:1,blocks:[open(5),block("Thématique 1",["Lancement","Présentation — {{1}}",120],["Reportage","Éléments de contexte — {{1}}",240],["Interview","Entretien — {{1}}",600],["Débat","Discussion et analyse — {{1}}",(mins-5-5)*60-120-240-600]),close(5)]});
const magazine=(name:string,mins:number):ShowTemplate=>({label:name,source:"Proposition éditoriale à valider",historical:false,minutes:mins,themeCount:1,blocks:[open(5),block("Thématique 1",["Reportage","Immersion — {{1}}",300],["Interview","Entretien — {{1}}",(mins-25)*60],["Chronique","Éclairage complémentaire — {{1}}",300],["Plateau","Réactions et perspectives — {{1}}",300]),close(5)]});
const le1245:Block[]=[block("Ouverture",["Générique","Générique",15],["Ouverture","Salutations des deux présentateurs",20],["Titres","Titres du journal",25]),...Array.from({length:4},(_,i)=>block("Actualité · sujets "+(i*5+1)+" à "+(i*5+5),...Array.from({length:5},(_,j)=>{const n=i*5+j+1;return [["Lancement","Lancement du sujet "+n+" · voix "+(n%2?1:2),10] as Row,subject(n)]}).flat())),block("Clôture",["Conclusion","Conclusion à deux voix",25],["Générique","Générique de fin",15])];
const templates:Record<string,ShowTemplate>={
 "mid-info":{label:"Trois dossiers et retours terrain",source:"Mid’Info du 9 décembre et conducteurs des 2, 7, 8 et 16 décembre 2026 ; minutage normalisé",historical:true,minutes:180,themeCount:3,blocks:[open(10),dossier(1,50),pause(1,300),dossier(2,50),pause(2,300),dossier(3,50),close(10)]},
 "parlons-en":{label:"Décryptage, terrain, entretien et débat",source:"Édition enregistrée du 16 décembre 2026 (8 séquences, 120 min) ; structure et durées reprises, titres neutralisés",historical:true,minutes:120,themeCount:1,blocks:[block("Générique et ouverture",["Générique","Générique d’ouverture",30],["Ouverture","Accueil et introduction — {{1}}",90]),block("Thématique 1",["Sujet","Analyse du sujet principal — {{1}}",1800],["Reportage","Reportage terrain — {{1}}",1800],["Interview","Entretien avec un expert — {{1}}",1200],["Débat","Débat d’opinion — {{1}}",1200]),block("Transition et clôture",["Publicité","Pause publicitaire",900],["Conclusion","Clôture de l’émission",180])]},
 "120-minutes":{label:"Tour de l’actualité et deux décryptages",source:"Édition enregistrée du 8 décembre 2026 (8 reportages et deux thèmes) ; temps rééquilibrés à 120 min",historical:true,minutes:120,themeCount:2,blocks:[open(5),journal(8),block("Thématique 1",["Annonce","Annonce — {{1}}",120],["Plateau","Comprendre le sujet — {{1}}",2100],["Conclusion","Synthèse — {{1}}",180]),pause(1,180),block("Thématique 2",["Annonce","Annonce — {{2}}",120],["Plateau","Décryptage — {{2}}",2100],["Conclusion","Synthèse — {{2}}",180]),close(8)]},
 "actu":{label:"Débat politique approfondi",source:"Édition du 8 décembre 2026 (15 séquences, 120 min) ; durées reprises",historical:true,minutes:120,themeCount:1,blocks:[block("Ouverture",["Générique","Générique et ouverture",120],["Ouverture","Présentation du thème et des invités — {{1}}",180]),block("Thématique 1",["Reportage","Constat de terrain — {{1}}",240],["Duplex","Duplex terrain ou témoignage — {{1}}",480],["Débat","Comprendre les faits — {{1}}",1200]),pause(1,180),block("Responsabilités et réactions",["Reportage","Les responsabilités — {{1}}",240],["Débat","Responsabilités et réponses — {{1}}",960],["Interview","Questions des téléspectateurs",720]),pause(2,180),block("Solutions et perspectives",["Autre","Retour plateau et infographie",480],["Débat","Quelles solutions ? — {{1}}",1200],["Débat","Dernier tour de table",660]),block("Clôture",["Conclusion","Synthèse et conclusion",300],["Générique","Générique de fin",60])]},
 "12-45":{label:"Journal de 20 sujets, sans publicité",source:"Consignes du 11 décembre pour l’édition du 13 décembre 2026 : 45 séquences, 20 reportages de 2 min et 20 lancements de 10 s, deux voix",historical:true,minutes:45,themeCount:0,blocks:le1245},
 "empreinte":{label:"Portrait et parcours en profondeur",source:"Discussion du 15 décembre 2026 : séquence Aux origines de 5 min ; autres rubriques proposées",historical:false,minutes:60,themeCount:1,blocks:[open(5),block("Aux origines",["Interview","Aux origines — {{1}}",300]),block("Parcours",["Interview","Le parcours — {{1}}",1200],["Reportage","Portrait / archives — {{1}}",300],["Interview","Les défis et moments décisifs — {{1}}",900]),block("Transmission",["Interview","Transmission et perspectives — {{1}}",300]),close(5)]},
 "chez-vous":magazine("Immersion, témoignages et réponses",90),
 "sport-plus":{label:"Actualité sportive et analyse",source:"Proposition éditoriale à valider ; créneau à définir",historical:false,minutes:60,themeCount:2,blocks:[open(5),block("Résultats",["Plateau","Résultats et faits marquants",600],["Reportage","Reportage sport — {{1}}",180]),block("Décryptage",["Interview","Invité / analyse — {{1}}",900],["Débat","Débat sport — {{2}}",1200]),block("Agenda et clôture",["Agenda","Agenda sportif",300],["Conclusion","Conclusion",90],["Générique","Générique de fin",30])]},
 "direct":{label:"Fil d’information en continu",source:"Proposition éditoriale à valider ; format direct à adapter au créneau",historical:false,minutes:60,themeCount:2,blocks:[open(5),block("Fil de l’actualité",["Annonce","Actualité principale — {{1}}",120],["Reportage","Reportage — {{1}}",180],["Duplex","Correspondant terrain — {{1}}",600],["Plateau","Décryptage — {{1}}",600]),block("Deuxième dossier",["Reportage","Reportage — {{2}}",180],["Interview","Entretien — {{2}}",600],["Plateau","Récapitulatif et dernières nouvelles",720]),close(5)]},
 "week":magazine("Récapitulatif de la semaine",60),
 "coeur":magazine("Entretien de fond",60),
 "afrique":debate("Débat Afrique",90),
 "soir":debate("Débat du soir",90),
};
export function showTemplate(show:Pick<Show,"id"|"description"|"minutes">):ShowTemplate{
 const found=templates[show.id];if(found)return found;
 const description=show.description.toLowerCase();
 if(/débat|debat|entretien/.test(description))return debate("Débat · structure proposée",Math.max(30,show.minutes||60));
 return magazine("Magazine · structure proposée",Math.max(30,show.minutes||60));
}
// Keep every sequence at least one second, adjust remainder exactly to chosen edition duration.
function fit(weights:number[],target:number):number[]{
 if(!Number.isInteger(target)||target<weights.length||target>86400||weights.some(w=>!Number.isFinite(w)||w<1))throw Error("Durée insuffisante pour ce modèle.");
 const total=weights.reduce((a,b)=>a+b,0);if(total===target)return [...weights];
 const remaining=target-weights.length;
 const ideal=weights.map(w=>w*remaining/total),result=ideal.map(n=>1+Math.floor(n));
 const order=ideal.map((n,i)=>({i,remainder:n-Math.floor(n)})).sort((a,b)=>b.remainder-a.remainder||a.i-b.i);
 const missing=target-result.reduce((a,b)=>a+b,0);
 for(let i=0;i<missing;i++)result[order[i].i]++;
 return result;
}
export function buildShowTemplate(model:ShowTemplate,minutes:number,themes:readonly string[]=[],reportTitles:readonly string[]=[]):Line[]{
 const target=minutes*60;
 const rows=model.blocks.flatMap((b,i)=>b.rows.map(([kind,title,seconds])=>({...line(kind),title:title.replace(/\{\{(\d+)\}\}/g,(_,n)=>themes[Number(n)-1]?.trim().slice(0,100)||"Thématique "+n+" à préciser"),seconds,blockId:"model-"+(i+1),blockTitle:b.title.replace(/^Thématique (\d+)$/,(_,n)=>themes[Number(n)-1]?.trim().slice(0,100)||"Thématique "+n)})));
 // A 12’45 at its regular length retains the precise 10-second launches and 2-minute reports.
 const durations=fit(rows.map(r=>r.seconds),target);
 return rows.map((r,i)=>{
  const numbered=r.title.match(/^Reportage (\d+) — titre à préciser$/)||r.title.match(/^Lancement du sujet (\d+) · voix [12]$/);
  const title=numbered?reportTitles[Number(numbered[1])-1]?.trim().slice(0,110):undefined;
  return {...r,title:title?(r.kind==="Lancement"?"Lancement — "+title+" · voix "+(Number(numbered![1])%2?1:2):title):r.title,seconds:durations[i]};
 });
}
