import QRCode from "qrcode";
import {editionTopics,guestArrival,GUEST_STUDIO_LOCATION,whatsappNumber} from "@/lib/guest-whatsapp";
import {timeSlot} from "@/lib/show-catalog";
import {NextResponse} from "next/server";
import {authorizeProduction} from "@/lib/admin-api";
import {canManageGuests} from "@/lib/production";
const fail=(error:string,status=400)=>NextResponse.json({error},{status,headers:{"Cache-Control":"private,no-store"}});
export async function POST(request:Request,{params}:{params:{guestId:string}}){
 const a=await authorizeProduction(request,"guests");if("response" in a)return a.response;
 if(!canManageGuests(a.appRole,a.roleMetiers))return fail("Accès réservé à la gestion des invitations.",403);
 if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(params.guestId))return fail("Invité introuvable.",404);
 const existing=await a.client.from("production_guest_invitation_links").select("token,expires_at,response").eq("guest_id",params.guestId).in("response",["confirmed","pending"]).gt("expires_at",new Date().toISOString()).maybeSingle();
 const current=await a.client.from("production_guests").select("stage,speaker_id,phone,name,conductor_id,air_date").eq("id",params.guestId).is("archived_at",null).maybeSingle();
 if(existing.error||current.error)return fail("Suivi de l’invitation indisponible.",503);
 if(!current.data)return fail("Invité introuvable.",404);
 let recipientPhone=current.data.phone||"",recipientName=current.data.name;
 if(current.data.speaker_id){
   const profile=await a.client.from("tv_speakers").select("name,phone").eq("id",current.data.speaker_id).maybeSingle();
   if(profile.error)return fail("Fiche invité indisponible.",503);
   if(!profile.data)return fail("Fiche invité introuvable.",409);
   recipientPhone=profile.data.phone||"";recipientName=profile.data.name;
 }
 const reuse=existing.data&&((existing.data.response==="pending"&&current.data.stage==="invite_sent")||(existing.data.response==="confirmed"&&["confirmed","qr_issued","en_route","arrived","makeup_1","makeup_2","ready","on_stage"].includes(current.data.stage)));
 const r=reuse?{data:existing.data,error:null}:await a.client.rpc("create_guest_confirmation_link",{p_guest:params.guestId,p_actor:a.userId});
 if(r.error||!r.data||typeof r.data.token!=="string")return fail(r.error?.code==="23514"?r.error.message:"Lien indisponible.",409);
 let topics="",presenter="",show="",start="",end="",theme="";
 const guest=current.data;
 if(guest.conductor_id){
   const id=guest.conductor_id;
   const [edition,items]=await Promise.all([
     a.client.from("production_conductors").select("name,edition_theme,presenter_name,planned_start,planned_duration_seconds").eq("id",id).eq("air_date",guest.air_date).is("archived_at",null).maybeSingle(),
     a.client.from("production_subjects").select("title,block_title,subject_type").eq("conductor_id",id).is("archived_at",null).is("hidden_at",null).order("position").limit(100)
   ]);
   const e=edition.data;
   if(e){
     topics=editionTopics(e.edition_theme||"",items.data??[]);
     presenter=e.presenter_name||"";
     theme=e.edition_theme||"";
     start=(e.planned_start||"").slice(0,5);
     const slot=timeSlot((e.planned_start||"").slice(0,5),Number(e.planned_duration_seconds)/60);
     end=slot?.slice(6)||"";
     show=slot?e.name.split(" · ")[0]+" · "+slot:e.name;
   }
 }
 const path="/invitation/"+r.data.token;
 const qrPng=await QRCode.toDataURL("https://www.tvplusaos.com"+path,{width:320,margin:3,errorCorrectionLevel:"M"}).catch(()=>null);
 return NextResponse.json({topics,presenter,show,start,end,theme,path,qrPng,recipientPhone:whatsappNumber(recipientPhone),recipientName,arrival:guestArrival(start,guest.air_date),location:GUEST_STUDIO_LOCATION,expiresAt:r.data.expires_at,response:r.data.response},{headers:{"Cache-Control":"private,no-store"}});
}