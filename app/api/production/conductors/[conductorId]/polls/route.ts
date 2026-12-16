import {withActionFeedback} from "@/lib/server-action-feedback";
import {NextResponse} from "next/server";
import {authorizeProduction} from "@/lib/admin-api";
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const fail=(error:string,status=400)=>NextResponse.json({error},{status,headers:{"Cache-Control":"private,no-store"}});
export async function GET(request:Request,{params}:{params:{conductorId:string}}){
 const a=await authorizeProduction(request,"writing");if("response" in a)return a.response;
 const id=params.conductorId;if(!uuid.test(id))return fail("Édition invalide.");
 const [c,s,p]=await Promise.all([a.client.from("production_conductors").select("id").eq("id",id).is("archived_at",null).maybeSingle(),a.client.from("production_subjects").select("id,title,booked_speaker_ids").eq("conductor_id",id).eq("subject_type","plateau").like("title","[Débat] %").is("archived_at",null).order("position"),a.client.from("production_polls").select("id,subject_id,token,status,question").eq("conductor_id",id).order("created_at")]);
 if(c.error||s.error||p.error)return fail("Sondages indisponibles.",503);
 if(!c.data)return fail("Édition introuvable.",404);
 const results=await Promise.all((p.data??[]).map(async poll=>{const r=await a.client.rpc("production_poll_results",{p_poll:poll.id});return {...poll,result:r.data??null}}));
 return NextResponse.json({debates:(s.data??[]).filter(d=>(d.booked_speaker_ids??[]).length>=2&&(d.booked_speaker_ids??[]).length<=4),polls:results},{headers:{"Cache-Control":"private,no-store"}});
}
async function handlePOST(request:Request,{params}:{params:{conductorId:string}}){
 const a=await authorizeProduction(request,"writing");if("response" in a)return a.response;
 const id=params.conductorId;if(!uuid.test(id))return fail("Édition invalide.");
 const b=await request.json().catch(()=>null);if(!b||typeof b!=="object")return fail("Requête invalide.");
 if(b.action==="create"){
  if(typeof b.subjectId!=="string"||!uuid.test(b.subjectId)||typeof b.question!=="string"||b.question.trim().length<5||b.question.length>255)return fail("Choisissez le débat et la question (5 à 255 caractères).");
  const r=await a.client.rpc("create_production_poll",{p_edition:id,p_subject:b.subjectId,p_question:b.question,p_actor:a.userId});
  if(r.error)return fail(r.error.code==="23505"?"Un sondage existe déjà pour ce débat.":r.error.code==="23514"?r.error.message:"Création impossible.",409);
  return NextResponse.json({id:r.data},{status:201});
 }
 if(!["open","close"].includes(b.action)||typeof b.pollId!=="string"||!uuid.test(b.pollId))return fail("Action invalide.");
 const c=await a.client.from("production_conductors").select("workflow_state").eq("id",id).is("archived_at",null).maybeSingle();
 if(c.error||!c.data||b.action==="open"&&["clos","archive"].includes(c.data.workflow_state))return fail("Édition indisponible.",409);
 const opening=b.action==="open",now=new Date().toISOString();
 const r=await a.client.from("production_polls").update(opening?{status:"open",opened_at:now}:{status:"closed",closed_at:now}).eq("id",b.pollId).eq("conductor_id",id).eq("status",opening?"draft":"open").select("id").maybeSingle();
 if(r.error||!r.data)return fail("Le sondage a changé. Actualisez.",409);
 return NextResponse.json({ok:true});
}
export const POST=withActionFeedback(handlePOST,b=>b.action==="open"?"Sondage ouvert":b.action==="close"?"Sondage clôturé":"Sondage créé en brouillon");
