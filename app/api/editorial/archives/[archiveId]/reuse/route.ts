import {NextResponse} from "next/server";
import {authorizeProduction} from "@/lib/admin-api";
import {canIndexArchives} from "@/lib/editorial";
const headers={"Cache-Control":"private,no-store"};
const fail=(error:string,status=400)=>NextResponse.json({error},{status,headers});
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
type Ctx={params:{archiveId:string}};
async function access(request:Request,ctx:Ctx){
 const auth=await authorizeProduction(request,"archives",["editorial","writing","timeline","digital"]);
 if("response" in auth)return auth;
 if(!canIndexArchives(auth.appRole,auth.roleMetiers))return {response:fail("Réutilisation réservée aux responsables éditoriaux et documentalistes.",403)};
 if(!uuid.test(ctx.params.archiveId))return {response:fail("Archive introuvable.",404)};
 return auth;
}
export async function GET(request:Request,ctx:Ctx){
 const auth=await access(request,ctx);if("response" in auth)return auth.response;
 const row=await auth.client.from("editorial_archive_usage").select("id,subject_id,purpose,rights_snapshot,created_at,subject:production_subjects(title)").eq("archive_id",ctx.params.archiveId).order("created_at",{ascending:false}).limit(100);
 if(row.error)return fail("Journal des réutilisations indisponible.",503);
 return NextResponse.json({items:row.data??[]},{headers});
}
export async function POST(request:Request,ctx:Ctx){
 const auth=await access(request,ctx);if("response" in auth)return auth.response;
 const b=await request.json().catch(()=>null);
 if(!b||typeof b!=="object"||Array.isArray(b)||Object.keys(b).some(k=>!["subjectId","purpose","rightsConfirmed"].includes(k))||typeof b.subjectId!=="string"||!uuid.test(b.subjectId)||typeof b.purpose!=="string"||!b.purpose.trim()||b.purpose.length>1000||b.rightsConfirmed!==true)return fail("Choisissez un sujet, précisez l’usage et confirmez les droits.");
 const r=await auth.client.rpc("link_editorial_archive_usage",{p_archive:ctx.params.archiveId,p_subject:b.subjectId,p_purpose:b.purpose.trim(),p_actor:auth.userId});
 if(r.error||!r.data)return fail(r.error?.code==="23505"?"Archive déjà associée à ce sujet.":r.error?.code==="23514"?"Archive, sujet ou droits incompatibles.":"Association non confirmée.",["23505","23514"].includes(r.error?.code||"")?409:503);
 return NextResponse.json({usage:r.data},{status:201,headers});
}
