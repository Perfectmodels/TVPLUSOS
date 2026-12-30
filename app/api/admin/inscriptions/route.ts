import {withActionFeedback} from "@/lib/server-action-feedback";
import {NextResponse} from "next/server";
import {authorizeAdmin} from "@/lib/admin-api";
import {isRoleKey} from "@/lib/types";
const headers={"Cache-Control":"private,no-store"};
const fail=(error:string,status=400)=>NextResponse.json({error},{status,headers});
export const dynamic="force-dynamic";
export async function GET(request:Request){
 const a=await authorizeAdmin(request);if("response" in a)return a.response;
 const status=new URL(request.url).searchParams.get("status")??"pending";
 if(!["pending","approved","rejected"].includes(status))return fail("Statut invalide.");
 const page=Number(new URL(request.url).searchParams.get("page")??1);if(!Number.isInteger(page)||page<1||page>10000)return fail("Page invalide.");
 const r=await a.client.from("staff_registration_requests").select("id,name,email,phone,requested_role,status,submitted_at,reviewed_at,member_id",{count:"exact"}).eq("status",status).eq("declaration_version",1).order("submitted_at",{ascending:false}).order("id").range((page-1)*50,page*50-1);
 if(r.error)return fail("Demandes indisponibles.",503);
 return NextResponse.json({requests:r.data??[],total:r.count??0},{headers});
}
async function handlePOST(request:Request){
 const a=await authorizeAdmin(request);if("response" in a)return a.response;
 const b=await request.json().catch(()=>null);
 if(!b||typeof b.id!=="string"||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(b.id)||typeof b.approve!=="boolean"||(b.approve&&!isRoleKey(b.role)))return fail("Décision invalide.");
 const version=await a.client.from("staff_registration_requests").select("declaration_version").eq("id",b.id).maybeSingle();if(version.error||version.data?.declaration_version!==1)return fail("Utilisez le dossier individuel.",409);
 const r=await a.client.rpc("review_staff_registration",{p_id:b.id,p_actor:a.userId,p_approve:b.approve,p_role:b.approve?b.role:null});
 if(r.error||!r.data)return fail(r.error?.code==="23514"?r.error.message:"Décision impossible. Vérifiez les demandes.",409);
 return NextResponse.json({ok:true,memberId:r.data.member_id},{headers});
}
export const POST=withActionFeedback(handlePOST,b=>b.approve?"Fiche validée — compte non créé":"Demande rejetée");
