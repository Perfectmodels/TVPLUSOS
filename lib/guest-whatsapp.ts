export function whatsappNumber(input:string){
 const raw=input.replace(/[\s().-]/g,"");
 if(/^0?\d{8}$/.test(raw)&&!raw.startsWith("00"))return "241"+raw.slice(-8);
 const digits=raw.replace(/^(\+|00)/,"").replace(/^2410(\d{8})$/,"241$1");
 return /^[1-9]\d{7,14}$/.test(digits)&&(!digits.startsWith("241")||digits.length===11)?digits:"";
}
export function bookingMessage(guest:{name:string;show_name:string;air_date:string},link:string){
 const day=new Date(guest.air_date+"T12:00:00+01:00").toLocaleDateString("fr-FR",{dateStyle:"full",timeZone:"Africa/Libreville"});
 return ["*TV+ Afrique | Invitation plateau*","","Bonjour "+guest.name+",","","Nous avons le plaisir de vous inviter à participer à *"+(guest.show_name||"une émission de TV+ Afrique")+"* le *"+day+"*.","","Merci de confirmer votre disponibilité via ce lien personnel.",link,"","Le jour de l’émission, ouvrez ce même lien pour télécharger votre QR code d’accès au plateau. Présentez-le à l’accueil et conservez-le jusqu’au passage en plateau.","","Ce lien et ce QR code sont personnels. Merci de ne pas les partager.","","La production de TV+ Afrique"].join("\n");
}
