import {NextResponse} from "next/server";
import {authorizeProduction} from "@/lib/admin-api";
import {canManageEditorial} from "@/lib/editorial";
import {isDate,isRecord,isUuid,SHIFTS,nextShift} from "@/lib/operational-continuity";
import {withActionFeedback} from "@/lib/server-action-feedback";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"private,no-store"};
const fail=(error:string,status=400)=>NextResponse.json({error},{status,headers});
const fields="id,title,period_start,period_end,status,content,generated_by,generated_at,created_at";
const openMissions="(validee,annulee,cloturee)";
async function access(request:Request){return authorizeProduction(request,"reports",["tasks","editorial"])}
export async function GET(request:Request){
 const a=await access(request);if("response" in a)return a.response;
 const r=await a.client.from("os_reports").select(fields).eq("report_type","quotidien").eq("content->>kind","handover").order("created_at",{ascending:false}).limit(50);
 if(r.error)return fail("Registre des passations indisponible.",503);
 return NextResponse.json({reports:r.data??[],canManage:canManageEditorial(a.appRole,a.roleMetiers)},{headers});
}
async function create(request:Request){
 const a=await access(request);if("response" in a)return a.response;
 if(!canManageEditorial(a.appRole,a.roleMetiers))return fail("Passation réservée aux responsables éditoriaux.",403);
 const b:unknown=await request.json().catch(()=>null);
 if(!isRecord(b)||!isDate(b.date)||typeof b.shift!=="string"||!SHIFTS.some(s=>s.key===b.shift)||typeof b.notes!=="string"||!b.notes.trim()||b.notes.length>6000)return fail("Date, tranche et consignes obligatoires.");
 const shift=SHIFTS.find(s=>s.key===b.shift)!;
 const now=new Date().toISOString();
 // Global operational backlog, intentionally not attributed to a tranche that is not yet modeled.
 const missions=await a.client.from("editorial_missions").select("id,title,status,priority,due_at",{count:"exact"}).is("archived_at",null).not("status","in",openMissions).order("due_at",{ascending:true,nullsFirst:false}).limit(100);
 if(missions.error)return fail("Les missions sont indisponibles. Aucune passation n’a été enregistrée.",503);
 const content={kind:"handover",shift:shift.key,nextShift:nextShift(shift.key),notes:b.notes.trim(),snapshotAt:now,scope:"backlog_global",missionTotal:missions.count,missions:missions.data??[]};
 const r=await a.client.from("os_reports").insert({title:"Passation · "+shift.label,report_type:"quotidien",period_start:b.date,period_end:b.date,status:"genere",content,generated_by:a.userId,generated_at:now}).select(fields).single();
 if(r.error||!r.data)return fail("Passation non confirmée. Vérifiez le registre avant de réessayer.",503);
 return NextResponse.json({report:r.data},{status:201,headers});
}
async function validate(request:Request){
 const a=await access(request);if("response" in a)return a.response;
 if(!canManageEditorial(a.appRole,a.roleMetiers))return fail("Validation réservée aux responsables éditoriaux.",403);
 const b:unknown=await request.json().catch(()=>null);
 if(!isRecord(b)||!isUuid(b.id))return fail("Passation invalide.");
 const old=await a.client.from("os_reports").select(fields).eq("id",b.id).eq("report_type","quotidien").eq("content->>kind","handover").maybeSingle();
 if(old.error)return fail("Passation indisponible.",503);
 if(!old.data)return fail("Passation introuvable.",404);
 if(old.data.status!=="genere")return fail("Passation déjà validée ou archivée.",409);
 const r=await a.client.from("os_reports").update({status:"valide",content:{...old.data.content,validatedBy:a.userId,validatedAt:new Date().toISOString()}}).eq("id",b.id).eq("status","genere").select(fields).maybeSingle();
 if(r.error)return fail("Validation non confirmée.",503);if(!r.data)return fail("La passation a changé.",409);
 return NextResponse.json({report:r.data},{headers});
}
export const POST=withActionFeedback(create,()=>"Passation enregistrée");
export const PATCH=withActionFeedback(validate,()=>"Passation validée");
