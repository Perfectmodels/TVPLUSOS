import {guestPassKey} from "@/lib/guest-pass-key";
import {randomUUID} from "node:crypto";
import {createGuestQrToken} from "@/lib/guest-qr";
import QRCode from "qrcode";
import {editionTopics,guestArrival,GUEST_STUDIO_LOCATION} from "@/lib/guest-whatsapp";
import {timeSlot} from "@/lib/show-catalog";
const today=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Africa/Libreville"}).format(new Date());
import {createClient} from "@supabase/supabase-js";
import {NextResponse} from "next/server";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"no-store","X-Robots-Tag":"noindex, nofollow","Referrer-Policy":"no-referrer"};
const fail=(error:string,status=400)=>NextResponse.json({error},{status,headers});
function db(){const u=process.env.NEXT_PUBLIC_SUPABASE_URL,k=process.env.SUPABASE_SERVICE_ROLE_KEY;return u&&k?createClient(u,k,{auth:{persistSession:false,autoRefreshToken:false}}):null}
const valid=(token:string)=>/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(token);
export async function GET(_request:Request,{params}:{params:{token:string}}){
 const client=db();if(!client)return fail("Service indisponible.",503);
 if(!valid(params.token))return fail("Invitation indisponible.",404);
 const l=await client.from("production_guest_invitation_links").select("guest_id,expires_at,response").eq("token",params.token).gt("expires_at",new Date().toISOString()).maybeSingle();
 if(l.error)return fail("Service indisponible.",503);if(!l.data)return fail("Lien expiré ou invalide.",410);
 const g=await client.from("production_guests").select("name,show_name,air_date,stage,conductor_id").eq("id",l.data.guest_id).is("archived_at",null).maybeSingle();
 if(g.error)return fail("Service indisponible.",503);if(!g.data)return fail("Invitation indisponible.",404);
 let show=g.data.show_name,topics="",presenter="",slot="",arrival="";
 if(g.data.conductor_id){
  const [edition,items]=await Promise.all([
   client.from("production_conductors").select("name,edition_theme,presenter_name,planned_start,planned_duration_seconds").eq("id",g.data.conductor_id).eq("air_date",g.data.air_date).is("archived_at",null).maybeSingle(),
   client.from("production_subjects").select("title,block_title,subject_type").eq("conductor_id",g.data.conductor_id).is("archived_at",null).is("hidden_at",null).order("position").limit(100)
  ]);
  if(!edition.error&&!items.error&&edition.data){
    const e=edition.data;
    show=e.name.split(" · ")[0];
    presenter=e.presenter_name||"";
    topics=editionTopics(e.edition_theme||"",items.data??[]);
    slot=timeSlot((e.planned_start||"").slice(0,5),Number(e.planned_duration_seconds)/60)||"";
    arrival=guestArrival(e.planned_start||"",g.data.air_date);
  }
 }
 return NextResponse.json({topics,presenter,slot,arrival,location:GUEST_STUDIO_LOCATION,stage:g.data.stage,available:g.data.air_date===today()&&g.data.stage!=="finished",name:g.data.name,show,date:g.data.air_date,response:l.data.response==="pending"&&g.data.stage!=="invite_sent"?"closed":l.data.response},{headers});
}
export async function POST(request:Request,{params}:{params:{token:string}}){
 const client=db();if(!client)return fail("Service indisponible.",503);if(!valid(params.token))return fail("Invitation indisponible.",404);
 const b=await request.json().catch(()=>null);if(b?.action==="pass"){
   const link=await client.from("production_guest_invitation_links").select("guest_id,expires_at").eq("token",params.token).eq("response","confirmed").gt("expires_at",new Date().toISOString()).maybeSingle();
   if(link.error)return fail("Service indisponible.",503);
   if(!link.data)return fail("Invitation non confirmée ou expirée.",410);
   const {data:g,error}=await client.from("production_guests").select("id,stage,air_date,qr_version").eq("id",link.data.guest_id).is("archived_at",null).maybeSingle();
   if(error)return fail("Service indisponible.",503);
   if(!g||g.air_date!==today()||!["confirmed","qr_issued","en_route","arrived","makeup_1","makeup_2","ready"].includes(g.stage))return fail("Le pass est disponible le jour de l’émission avant le passage en plateau.",409);
   const version=g.stage==="confirmed"?randomUUID():g.qr_version;
   if(!version)return fail("Contactez la production pour votre pass.",409);
   try{
     const expires=Math.floor(Math.min(Date.parse(link.data.expires_at),Date.parse(g.air_date+"T23:59:59+01:00"))/1000);
     const image=await QRCode.toDataURL(createGuestQrToken(g.id,version,expires,await guestPassKey(client)),{width:800,margin:4,errorCorrectionLevel:"M"});
     if(g.stage==="confirmed"){
       const stamp=new Date().toISOString();
       const updated=await client.from("production_guests").update({qr_version:version,qr_issued_at:stamp,updated_at:stamp,stage:"qr_issued"}).eq("id",g.id).eq("stage","confirmed").eq("air_date",g.air_date).is("archived_at",null).select("id").maybeSingle();
       if(!updated.data)return fail("Actualisez votre invitation puis réessayez.",409);
     }
     return NextResponse.json({image},{headers});
   }catch{return fail("QR indisponible. Contactez la production.",503)}
 }
 if(!b||typeof b.confirm!=="boolean")return fail("Réponse invalide.");
 const r=await client.rpc("respond_guest_confirmation",{p_token:params.token,p_confirm:b.confirm});
 if(r.error)return fail("Enregistrement impossible.",503);
 if(r.data!=="confirmed"&&r.data!=="declined")return fail("Invitation expirée ou clôturée.",410);
 if(r.data==="confirmed"){
   // A confirmed guest must still be able to open the pass on the air date.
   const link=await client.from("production_guest_invitation_links").select("guest_id,expires_at").eq("token",params.token).eq("response","confirmed").maybeSingle();
   if(link.data){
     const guest=await client.from("production_guests").select("air_date").eq("id",link.data.guest_id).is("archived_at",null).maybeSingle();
     if(guest.data){
       const end=new Date(guest.data.air_date+"T23:59:59+01:00");
       if(end.getTime()>Date.parse(link.data.expires_at)){
         const extended=await client.from("production_guest_invitation_links").update({expires_at:end.toISOString()}).eq("token",params.token).eq("response","confirmed").gt("expires_at",new Date().toISOString());
         if(extended.error)return fail("Présence confirmée. Contactez la production pour le pass.",503);
       }
     }
   }
 }
 return NextResponse.json({response:r.data},{headers});
}