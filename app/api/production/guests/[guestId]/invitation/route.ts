import {editionTopics} from "@/lib/guest-whatsapp";
import {timeSlot} from "@/lib/show-catalog";
import {NextResponse} from "next/server";
import {authorizeProduction} from "@/lib/admin-api";
import {canManageGuests} from "@/lib/production";
const fail=(error:string,status=400)=>NextResponse.json({error},{status,headers:{"Cache-Control":"private,no-store"}});
export async function POST(request:Request,{params}:{params:{guestId:string}}){
 const a=await authorizeProduction(request,"guests");if("response" in a)return a.response;
 if(!canManageGuests(a.appRole,a.roleMetiers))return fail("Accès réservé à la gestion des invitations.",403);
 if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(params.guestId))return fail("Invité introuvable.",404);
 const r=await a.client.rpc("create_guest_confirmation_link",{p_guest:params.guestId,p_actor:a.userId});
 if(r.error||!r.data||typeof r.data.token!=="string")return fail(r.error?.code==="23514"?r.error.message:"Lien indisponible.",409);
 let topics="",presenter="",show="";
 const guest=await a.client.from("production_guests").select("conductor_id,air_date").eq("id",params.guestId).is("archived_at",null).maybeSingle();
 if(guest.data?.conductor_id){
   const id=guest.data.conductor_id;
   const [edition,items]=await Promise.all([
     a.client.from("production_conductors").select("name,edition_theme,presenter_name,planned_start,planned_duration_seconds").eq("id",id).eq("air_date",guest.data.air_date).is("archived_at",null).maybeSingle(),
     a.client.from("production_subjects").select("title,block_title,subject_type").eq("conductor_id",id).is("archived_at",null).is("hidden_at",null).order("position").limit(100)
   ]);
   const e=edition.data;
   if(e){
     topics=editionTopics(e.edition_theme||"",items.data??[]);
     presenter=e.presenter_name||"";
     const slot=timeSlot((e.planned_start||"").slice(0,5),Number(e.planned_duration_seconds)/60);
     show=slot?e.name.split(" · ")[0]+" · "+slot:e.name;
   }
 }
 return NextResponse.json({topics,presenter,show,path:"/invitation/"+r.data.token,expiresAt:r.data.expires_at,response:r.data.response},{headers:{"Cache-Control":"private,no-store"}});
}