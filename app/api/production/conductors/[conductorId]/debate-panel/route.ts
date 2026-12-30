import {NextResponse} from "next/server";
import {authorizeProduction} from "@/lib/admin-api";
import {assignmentUUID,validSpeakerIds} from "@/lib/sequence-assignments";
const headers={"Cache-Control":"private,no-store"};
const fail=(error:string,status=400)=>NextResponse.json({error},{status,headers});
export async function POST(request:Request,{params}:{params:{conductorId:string}}){
 const a=await authorizeProduction(request,"writing");if("response" in a)return a.response;
 const b=await request.json().catch(()=>null);
 if(!assignmentUUID.test(params.conductorId)||!b||typeof b.version!=="string"||!Number.isFinite(Date.parse(b.version))||!Array.isArray(b.subjectIds)||b.subjectIds.length<1||b.subjectIds.length>100||!b.subjectIds.every((id:unknown)=>typeof id==="string"&&assignmentUUID.test(id))||new Set(b.subjectIds).size!==b.subjectIds.length||!validSpeakerIds(b.speakerIds)||b.speakerIds.length<2)return fail("Choisissez les débats et deux à quatre invités distincts.");
 const r=await a.client.rpc("assign_debate_panel",{p_edition:params.conductorId,p_actor:a.userId,p_expected:b.version,p_subjects:b.subjectIds,p_speakers:b.speakerIds});
 if(r.error)return fail(r.error.code==="23514"?r.error.message:"Aucune affectation n’a été confirmée.",409);
 return NextResponse.json({updated:r.data},{headers});
}
