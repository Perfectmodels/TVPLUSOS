import { NextResponse } from "next/server";
import { authorizeProduction } from "@/lib/admin-api";
import { canManageEditorial } from "@/lib/editorial";
import { withActionFeedback } from "@/lib/server-action-feedback";
const headers={"Cache-Control":"private, no-store"};
const fail=(error:string,status=400)=>NextResponse.json({error},{status,headers});
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
async function handlePATCH(request:Request,{params}:{params:{conductorId:string}}){
 const auth=await authorizeProduction(request,"writing");
 if("response" in auth)return auth.response;
 if(!canManageEditorial(auth.appRole,auth.roleMetiers))return fail("Masquage réservé aux responsables éditoriaux.",403);
 const b=await request.json().catch(()=>null);
 if(!uuid.test(params.conductorId)||!b||typeof b!=="object"||Array.isArray(b)||Object.keys(b).some(k=>!["subjectId","hidden","version"].includes(k))||typeof b.subjectId!=="string"||!uuid.test(b.subjectId)||typeof b.hidden!=="boolean"||typeof b.version!=="string"||!/^\d{4}-\d{2}-\d{2}T/.test(b.version)||!Number.isFinite(Date.parse(b.version)))return fail("Séquence ou version invalide.");
 const r=await auth.client.rpc("set_tv_sequence_hidden",{p_edition:params.conductorId,p_subject:b.subjectId,p_hidden:b.hidden,p_expected:b.version,p_actor:auth.userId});
 if(r.error||!r.data)return fail(r.error?.code==="23514"||r.error?.code==="P0002"?"État ou version incompatible. Actualisez le conducteur.":"Modification non confirmée.",r.error?.code==="23514"||r.error?.code==="P0002"?409:503);
 return NextResponse.json({subject:r.data},{headers});
}
export const PATCH=withActionFeedback(handlePATCH,b=>b.hidden?"Séquence masquée":"Séquence réintégrée");
