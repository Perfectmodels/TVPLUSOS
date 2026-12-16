import {withActionFeedback} from "@/lib/server-action-feedback";
import {randomBytes,createHash} from "node:crypto";
import {NextResponse} from "next/server";
import {authorizeAdmin} from "@/lib/admin-api";
import {uuid,headers,fail,textValid,primaryOrg} from "@/lib/platform-admin";
export const runtime="nodejs";export const dynamic="force-dynamic";
export async function GET(request:Request){
 const a=await authorizeAdmin(request);if("response" in a)return a.response;
 const [c,e,h]=await Promise.all([
 a.client.from("tv_gateway_connectors").select("id,name,conductor_id,expires_at,revoked_at,last_seen_at,created_at").order("created_at",{ascending:false}).limit(100),
 a.client.from("production_conductors").select("id,name,air_date,workflow_state").is("archived_at",null).in("workflow_state",["valide","transfere_antenne","clos"]).order("air_date",{ascending:false}).limit(100),
 a.client.from("tv_gateway_audit").select("id,connector_id,action,created_at").order("created_at",{ascending:false}).limit(50)]);
 if(c.error||e.error||h.error)return fail("Gateway indisponible.",503);
 return NextResponse.json({connectors:c.data??[],editions:e.data??[],history:h.data??[]},{headers});
}
async function handlePOST(request:Request){
 const a=await authorizeAdmin(request);if("response" in a)return a.response;
 const b=await request.json().catch(()=>null);if(!b)return fail("Demande invalide.");
 if(b.action==="revoke"){
  if(typeof b.id!=="string"||!uuid.test(b.id))return fail("Identifiant invalide.");
  const r=await a.client.from("tv_gateway_connectors").update({revoked_at:new Date().toISOString()}).eq("id",b.id).is("revoked_at",null).select("id").maybeSingle();
  if(r.error||!r.data)return fail("Connecteur déjà révoqué ou introuvable.",409);
  return NextResponse.json({ok:true},{headers});
 }
 if(b.action!=="create"||!textValid(b.name,2,100)||typeof b.editionId!=="string"||!uuid.test(b.editionId)||!Number.isInteger(b.days)||b.days<1||b.days>30)return fail("Connecteur invalide.");
 const e=await a.client.from("production_conductors").select("id").eq("id",b.editionId).is("archived_at",null).in("workflow_state",["valide","transfere_antenne","clos"]).maybeSingle();
 if(e.error||!e.data)return fail("Choisissez une édition validée.",409);
 const token="tvag_"+randomBytes(32).toString("hex");
 const r=await a.client.from("tv_gateway_connectors").insert({name:b.name.trim(),organization_id:primaryOrg,conductor_id:b.editionId,key_hash:createHash("sha256").update(token).digest("hex"),expires_at:new Date(Date.now()+b.days*86400000).toISOString(),created_by:a.userId}).select("id").single();
 if(r.error)return fail("Création impossible.",503);
 return NextResponse.json({id:r.data.id,token},{status:201,headers});
}
export const POST=withActionFeedback(handlePOST,b=>b.action==="revoke"?"Clé révoquée":"Clé Gateway créée");
