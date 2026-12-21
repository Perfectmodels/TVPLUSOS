import {withActionFeedback} from "@/lib/server-action-feedback";
import {NextResponse} from "next/server";
import {authorizeAdmin} from "@/lib/admin-api";
import {PRODUCTION_MODULES,isProductionModule} from "@/lib/production";
import {normalizeRoleMetiers} from "@/lib/types";
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const headers={"Cache-Control":"private,no-store"};
const fail=(error:string,status=400)=>NextResponse.json({error},{status,headers});
export const dynamic="force-dynamic";
export async function GET(request:Request){
 const a=await authorizeAdmin(request);if("response" in a)return a.response;
 const q=new URL(request.url).searchParams;
 const account=q.get("account");
 if(account){
  if(!uuid.test(account))return fail("Compte invalide.");
  const [p,r,h]=await Promise.all([
    a.client.from("profiles").select("id,nom,role,role_metier,role_metiers").eq("id",account).maybeSingle(),
    a.client.from("account_module_restrictions").select("denied_modules,revision,reason,updated_at").eq("account_id",account).maybeSingle(),
    a.client.from("account_module_restriction_history").select("id,actor_id,previous_modules,denied_modules,reason,created_at").eq("account_id",account).order("created_at",{ascending:false}).limit(30)
  ]);
  if(p.error||r.error||h.error)return fail("Permissions indisponibles.",503);if(!p.data)return fail("Compte introuvable.",404);
  return NextResponse.json({account:{...p.data,role_metiers:normalizeRoleMetiers(p.data.role_metiers,p.data.role_metier)},restriction:r.data??null,history:h.data??[],modules:PRODUCTION_MODULES},{headers});
 }
 const page=Number(q.get("page")??1);if(!Number.isInteger(page)||page<1||page>10000)return fail("Page invalide.");
 const r=await a.client.from("profiles").select("id,nom,role,role_metier,role_metiers",{count:"exact"}).neq("role","admin").neq("role","en_attente").order("nom").order("id").range((page-1)*50,page*50-1);
 if(r.error)return fail("Comptes indisponibles.",503);
 const rows=r.data??[];
 const limits=rows.length?await a.client.from("account_module_restrictions").select("account_id,denied_modules").in("account_id",rows.map(x=>x.id)):{data:[],error:null};
 if(limits.error)return fail("Restrictions indisponibles.",503);
 return NextResponse.json({accounts:rows.map(x=>({...x,role_metiers:normalizeRoleMetiers(x.role_metiers,x.role_metier),limits:limits.data?.find(y=>y.account_id===x.id)?.denied_modules??[]})),total:r.count??0},{headers});
}
async function handlePOST(request:Request){
 const a=await authorizeAdmin(request);if("response" in a)return a.response;
 const b=await request.json().catch(()=>null);
 if(!b||typeof b.accountId!=="string"||!uuid.test(b.accountId)||!Array.isArray(b.denied)||b.denied.length>12||!b.denied.every(isProductionModule)||typeof b.reason!=="string"||!b.reason.trim()||b.reason.length>300||!(b.revision===null||typeof b.revision==="string"&&uuid.test(b.revision)))return fail("Restrictions invalides.");
 const r=await a.client.rpc("set_account_module_restrictions",{p_account:b.accountId,p_actor:a.userId,p_denied:b.denied,p_reason:b.reason,p_revision:b.revision});
 if(r.error||!r.data)return fail(r.error?.code==="23514"?r.error.message:"Enregistrement impossible.",409);
 return NextResponse.json({ok:true},{headers});
}
export const POST=withActionFeedback(handlePOST,()=>"Restrictions enregistrées");
