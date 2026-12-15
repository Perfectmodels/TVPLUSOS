import {readKind,requiresResponsible} from "@/lib/rundown";
import type {SubjectType} from "@/lib/production";
export const assignmentUUID=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export function validSpeakerIds(value:unknown):value is string[]{return Array.isArray(value)&&value.length<=4&&value.every(x=>typeof x==="string"&&assignmentUUID.test(x))&&new Set(value).size===value.length}
export function assignmentError(title:string,type:SubjectType,staff:unknown,speakers:unknown){
 if(staff!==null&&staff!==undefined&&(typeof staff!=="string"||!assignmentUUID.test(staff)))return "Journaliste responsable invalide.";
 if(!validSpeakerIds(speakers))return "Liste d’intervenants invalide.";
 const kind=readKind(title,type);
 if(requiresResponsible(kind)&&!staff)return "Le JRI responsable est obligatoire pour cette séquence.";
 if(kind==="Débat"&&(speakers.length<2||speakers.length>4))return "Réservez deux à quatre intervenants pour ce débat.";
 if(kind!=="Débat"&&speakers.length)return "Les réservations de cette séquence sont réservées au débat.";
 return null;
}
