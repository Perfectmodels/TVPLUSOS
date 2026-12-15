import {NextResponse} from "next/server";
import {authorizeAdmin} from "@/lib/admin-api";
export const dynamic="force-dynamic";
const fail=(error:string,status=400)=>NextResponse.json({error},{status,headers:{"Cache-Control":"private,no-store"}});
export async function GET(request:Request){
 const a=await authorizeAdmin(request);if("response" in a)return a.response;
 const p=Number(new URL(request.url).searchParams.get("page")??1);if(!Number.isInteger(p)||p<1||p>10000)return fail("Page invalide.");
 const r=await a.client.from("production_audience_subscribers").select("id,first_name,age,sex,whatsapp,consent_at,opted_out_at",{count:"exact"}).order("consent_at",{ascending:false}).order("id").range((p-1)*50,p*50-1);
 if(r.error)return fail("Registre indisponible.",503);
 return NextResponse.json({contacts:r.data??[],total:r.count??0},{headers:{"Cache-Control":"private,no-store"}});
}
export async function PATCH(request:Request){
 const a=await authorizeAdmin(request);if("response" in a)return a.response;
 const b=await request.json().catch(()=>null);
 if(!b||typeof b.id!=="string"||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(b.id)||b.action!=="opt_out")return fail("Requête invalide.");
 const r=await a.client.from("production_audience_subscribers").update({opted_out_at:new Date().toISOString()}).eq("id",b.id).is("opted_out_at",null).select("id").maybeSingle();
 if(r.error)return fail("Retrait impossible.",503);
 if(!r.data)return fail("Contact introuvable ou déjà désinscrit.",409);
 await a.client.from("activity_log").insert({actor_id:a.userId,role_key:"community_manager",entity_id:b.id,action:"update",summary:"Retrait du consentement WhatsApp"});
 return NextResponse.json({ok:true},{headers:{"Cache-Control":"private,no-store"}});
}