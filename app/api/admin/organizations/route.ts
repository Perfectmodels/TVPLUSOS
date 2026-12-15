import {NextResponse} from "next/server";
import {authorizeAdmin} from "@/lib/admin-api";
import {uuid,headers,fail,textValid} from "@/lib/platform-admin";
export const dynamic="force-dynamic";
export async function GET(request:Request){
 const a=await authorizeAdmin(request);if("response" in a)return a.response;
 const [o,m]=await Promise.all([a.client.from("tv_organizations").select("id,slug,name,state,created_at").order("name").limit(200),a.client.from("tv_media_entities").select("id,organization_id,name,kind").order("name").limit(500)]);
 if(o.error||m.error)return fail("Registre indisponible.",503);
 return NextResponse.json({organizations:o.data??[],media:m.data??[]},{headers});
}
export async function POST(request:Request){
 const a=await authorizeAdmin(request);if("response" in a)return a.response;
 const b=await request.json().catch(()=>null);if(!b||!textValid(b.name,2,100))return fail("Nom invalide.");
 if(b.action==="organization"){
  if(typeof b.slug!=="string"||!/^[a-z0-9][a-z0-9-]{1,59}$/.test(b.slug)||b.slug==="tvplus-afrique")return fail("Identifiant invalide.");
  const r=await a.client.from("tv_organizations").insert({name:b.name.trim(),slug:b.slug,state:"draft",created_by:a.userId});
  if(r.error)return fail(r.error.code==="23505"?"Identifiant déjà utilisé.":"Création impossible.",409);
 }else if(b.action==="media"){
  if(typeof b.organizationId!=="string"||!uuid.test(b.organizationId)||!["television","radio","digital"].includes(b.kind))return fail("Entité invalide.");
  const o=await a.client.from("tv_organizations").select("id").eq("id",b.organizationId).neq("state","archived").maybeSingle();
  if(o.error||!o.data)return fail("Organisation indisponible.",409);
  const r=await a.client.from("tv_media_entities").insert({organization_id:b.organizationId,name:b.name.trim(),kind:b.kind});
  if(r.error)return fail("Entité déjà enregistrée ou indisponible.",409);
 }else return fail("Action inconnue.");
 return NextResponse.json({ok:true},{status:201,headers});
}