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
export function bookingMessage(guest:{name:string;show_name:string;air_date:string},link:string){
 return ["*TV+ Afrique | Invitation plateau*","","Bonjour "+guest.name+",","",invitationText(guest.show_name,guest.air_date,true),"","Merci de confirmer votre disponibilité via ce lien personnel.",link,"","Le jour de l’émission, ouvrez ce même lien pour télécharger votre QR code d’accès au plateau. Présentez-le à l’accueil et conservez-le jusqu’au passage en plateau.","","Ce lien et ce QR code sont personnels. Merci de ne pas les partager.","","La production de TV+ Afrique"].join("\n");
}
