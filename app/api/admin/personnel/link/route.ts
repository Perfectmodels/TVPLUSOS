import {withActionFeedback} from "@/lib/server-action-feedback";
import {NextResponse} from "next/server";
import {authorizeAdmin} from "@/lib/admin-api";
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const fail=(error:string,status=400)=>NextResponse.json({error},{status});
async function handlePOST(request:Request){
 const a=await authorizeAdmin(request);if("response" in a)return a.response;
 const b=await request.json().catch(()=>null);
 if(!b||typeof b.memberId!=="string"||!uuid.test(b.memberId)||typeof b.accountId!=="string"||!uuid.test(b.accountId)||!["link","unlink"].includes(b.action))return fail("Liaison invalide.");
 const r=await a.client.rpc("manage_staff_account_link",{p_member:b.memberId,p_account:b.accountId,p_actor:a.userId,p_remove:b.action==="unlink"});
 if(r.error)return fail(r.error.code==="23505"?"Ce compte ou cette fiche est déjà associé.":r.error.code==="23514"?r.error.message:"Liaison impossible.",409);
 return NextResponse.json({ok:true});
}
export const POST=withActionFeedback(handlePOST,b=>b.action==="unlink"?"Compte dissocié":"Compte associé au collaborateur");
