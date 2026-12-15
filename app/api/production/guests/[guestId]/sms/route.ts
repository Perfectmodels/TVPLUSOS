import {NextResponse} from "next/server";
import {authorizeProduction} from "@/lib/admin-api";
import {canManageGuests} from "@/lib/production";
import {internationalSmsNumber,sendInvitationSms,vonageConfig} from "@/lib/vonage-sms";
export const dynamic="force-dynamic";
export const maxDuration=30;
const fail=(error:string,status=400)=>NextResponse.json({error},{status,headers:{"Cache-Control":"private,no-store"}});
export async function POST(request:Request,{params}:{params:{guestId:string}}){
 const auth=await authorizeProduction(request,"guests");if("response" in auth)return auth.response;
 if(!canManageGuests(auth.appRole,auth.roleMetiers))return fail("Envoi réservé aux responsables des invitations.",403);
 if(!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(params.guestId))return fail("Invité introuvable.",404);
 const body=await request.json().catch(()=>null);
 if(!body||body.confirm!==true)return fail("Confirmez explicitement l’envoi du SMS.");
 const config=vonageConfig();if(!config)return fail("Configurez Vonage et un expéditeur autorisé dans les variables serveur.",503);
 const id=params.guestId;
 const result=await auth.client.from("production_guests").select("id,name,phone,show_name,air_date,stage,sms_invitation_status").eq("id",id).is("archived_at",null).maybeSingle();
 if(result.error)return fail("Lecture de l’invitation impossible.",503);
 const g=result.data;if(!g)return fail("Invité introuvable.",404);
 if(g.stage!=="invite_sent")return fail("Le parcours a déjà avancé.",409);
 if(!["not_sent","rejected"].includes(g.sms_invitation_status))return fail("SMS déjà accepté, en cours ou à vérifier auprès de Vonage. Aucun renvoi automatique.",409);
 const number=internationalSmsNumber(g.phone??"");if(!number)return fail("Renseignez un numéro international valide dans la fiche invité.");
 const message=("TV+ Afrique : Bonjour "+g.name+", vous etes invite(e) a "+(g.show_name||"notre emission")+" le "+g.air_date+". Merci de confirmer votre disponibilite aupres de notre equipe.").normalize("NFC");
 if(message.length>320)return fail("Invitation trop longue : raccourcissez le nom ou l’intitulé de l’émission.");
 const attempt=new Date().toISOString();
 const claim=await auth.client.from("production_guests").update({sms_invitation_status:"sending",sms_invitation_attempted_at:attempt,sms_invitation_actor:auth.userId}).eq("id",id).eq("stage","invite_sent").eq("sms_invitation_status",g.sms_invitation_status).is("archived_at",null).select("id").maybeSingle();
 if(claim.error||!claim.data)return fail("L’invitation a changé. Actualisez avant de continuer.",409);
 const sent=await sendInvitationSms(config,number,message);
 const saved=await auth.client.from("production_guests").update({sms_invitation_status:sent.status,sms_invitation_uuid:sent.status==="accepted"?sent.uuid:null,sms_invitation_accepted_at:sent.status==="accepted"?new Date().toISOString():null}).eq("id",id).eq("sms_invitation_attempted_at",attempt).select("id").maybeSingle();
 if(saved.error||!saved.data)return fail("Résultat d’envoi à vérifier dans Vonage. Ne renvoyez pas automatiquement.",502);
 if(sent.status!=="accepted"){
  return sent.status==="rejected"?fail("Vonage a refusé le SMS. Vérifiez le compte, le crédit et l’expéditeur.",502):fail("Résultat incertain. Vérifiez le tableau de bord Vonage avant tout renvoi.",502);
 }
 return NextResponse.json({accepted:true,messageUUID:sent.uuid},{headers:{"Cache-Control":"private,no-store"}});
}
