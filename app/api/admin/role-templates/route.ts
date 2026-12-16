import {withActionFeedback} from "@/lib/server-action-feedback";
import {NextResponse} from "next/server";
import {authorizeAdmin} from "@/lib/admin-api";
import {isRoleKey} from "@/lib/types";
import {isProductionModule} from "@/lib/production";
import {uuid,headers,fail,textValid} from "@/lib/platform-admin";
export const dynamic="force-dynamic";
export async function GET(request:Request){
 const a=await authorizeAdmin(request);if("response" in a)return a.response;
 const [t,p,h]=await Promise.all([
 a.client.from("custom_role_templates").select("*").order("archived").order("name").limit(200),
 a.client.from("profiles").select("id,nom,role,role_metiers").neq("role","admin").neq("role","en_attente").order("nom").limit(500),
 a.client.from("custom_role_application_history").select("id,template_name,account_id,applied_roles,denied_modules,reason,created_at").order("created_at",{ascending:false}).limit(50)]);
 if(t.error||p.error||h.error)return fail("Modèles indisponibles.",503);
 return NextResponse.json({templates:t.data??[],accounts:p.data??[],history:h.data??[]},{headers});
}
async function handlePOST(request:Request){
 const a=await authorizeAdmin(request);if("response" in a)return a.response;
 const b=await request.json().catch(()=>null);if(!b||typeof b!=="object")return fail("Demande invalide.");
 if(b.action==="save"){
  if(!(b.id===null||typeof b.id==="string"&&uuid.test(b.id))||!(b.revision===null||typeof b.revision==="string"&&uuid.test(b.revision))||!textValid(b.name,2,80)||!textValid(b.description,0,500)||!Array.isArray(b.roles)||!b.roles.length||b.roles.length>15||!b.roles.every(isRoleKey)||!Array.isArray(b.denied)||b.denied.length>12||!b.denied.every(isProductionModule)||typeof b.archived!=="boolean")return fail("Modèle invalide.");
  const r=await a.client.rpc("save_custom_role_template",{p_id:b.id,p_revision:b.revision,p_name:b.name,p_description:b.description,p_roles:[...new Set(b.roles)],p_denied:[...new Set(b.denied)],p_archived:b.archived,p_actor:a.userId});
  if(r.error)return fail(r.error.code==="23505"?"Ce nom existe déjà.":r.error.code==="23514"?r.error.message:"Enregistrement impossible.",409);
  return NextResponse.json({ok:true},{headers});
 }
 if(b.action==="apply"){
  if(![b.id,b.revision,b.accountId].every(x=>typeof x==="string"&&uuid.test(x))||!textValid(b.reason,1,300))return fail("Affectation invalide.");
  const r=await a.client.rpc("apply_custom_role_template",{p_template:b.id,p_revision:b.revision,p_account:b.accountId,p_actor:a.userId,p_reason:b.reason});
  if(r.error)return fail(r.error.code==="23514"?r.error.message:"Affectation impossible.",409);
  return NextResponse.json({ok:true},{headers});
 }
 return fail("Action inconnue.");
}
export const POST=withActionFeedback(handlePOST,b=>b.action==="apply"?"Rôle appliqué au compte":"Modèle de rôle enregistré");
