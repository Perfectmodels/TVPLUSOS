import {NextResponse} from "next/server";
import {authorizeUser} from "@/lib/admin-api";
import {attendanceUuid,object} from "@/lib/attendance-input";
// Compatibility endpoint for the existing desk; old 'pointeur' is NOT an acceptance
// permission. All mutations go through the same reception authorization and audit.
export async function POST(request:Request){
 const a=await authorizeUser(request);if("response" in a)return a.response;
 const body=await request.json().catch(()=>null);
 if(!object(body)||Object.keys(body).some(k=>k!=="memberId"&&k!=="action")||typeof body.memberId!=="string"||!attendanceUuid.test(body.memberId)||!["arrivee","depart"].includes(String(body.action)))return NextResponse.json({error:"Informations de pointage invalides."},{status:400});
 const r=await a.client.rpc("attendance_record",{p_actor:a.userId,p_member:body.memberId,p_action:body.action,p_mode:"reception",p_reason:null,p_note:"",p_lat:null,p_lon:null,p_accuracy:null,p_measured_at:null});
 if(r.error||!r.data)return NextResponse.json({error:r.error?.code==="42501"?"Habilitation accueil requise.":r.error?.code==="23514"?r.error.message:"Pointage non confirmé."},{status:r.error?.code==="42501"?403:r.error?.code==="23514"?409:503});
 return NextResponse.json(r.data,{status:201});
}
