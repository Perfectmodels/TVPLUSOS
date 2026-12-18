import {NextResponse} from "next/server";
import {authorizeProduction,type AdminContext} from "@/lib/admin-api";
import {canAccessProductionModule} from "@/lib/production";
import {responsibleMemberFor,assignmentFilter} from "@/lib/staff-account";
const fail=(error:string,status=400)=>NextResponse.json({error},{status,headers:{"Cache-Control":"private,no-store"}});
async function access(request:Request,id:string):Promise<{response:NextResponse}|{a:AdminContext;closed:boolean}>{
 const a=await authorizeProduction(request,["writing","timeline","presenter"]);if("response" in a)return a;
 if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id))return {response:fail("Édition introuvable.",404)};
 const c=await a.client.from("production_conductors").select("id,workflow_state").eq("id",id).is("archived_at",null).maybeSingle();
 if(c.error||!c.data)return {response:fail("Édition indisponible.",404)};
 if(a.presentedIds?.includes(id)===false || !canAccessProductionModule(a.appRole,a.roleMetiers,"writing")&&!canAccessProductionModule(a.appRole,a.roleMetiers,"presenter")){
  const member=await responsibleMemberFor(a).catch(()=>undefined);
  if(member===undefined)return {response:fail("Liaison indisponible.",503)};
  const row=await a.client.from("production_subjects").select("id").eq("conductor_id",id).is("archived_at",null).or(assignmentFilter(a.userId,member)).limit(1);
  if(row.error||!row.data?.length)return {response:fail("Vous ne participez pas à cette édition.",403)};
 }
 return {a,closed:["clos","archive"].includes(c.data.workflow_state)};
}
export async function GET(request:Request,{params}:{params:{conductorId:string}}){
 const result=await access(request,params.conductorId);if("response" in result)return result.response;
 const r=await result.a.client.from("production_edition_chat").select("id,author_name,body,created_at").eq("conductor_id",params.conductorId).order("created_at",{ascending:false}).order("id",{ascending:false}).limit(100);
 if(r.error)return fail("Discussion indisponible.",503);
 return NextResponse.json({messages:(r.data??[]).reverse(),closed:result.closed},{headers:{"Cache-Control":"private,no-store"}});
}
export async function POST(request:Request,{params}:{params:{conductorId:string}}){
 const result=await access(request,params.conductorId);if("response" in result)return result.response;
 if(result.closed)return fail("Cette discussion est clôturée.",409);
 const b=await request.json().catch(()=>null);
 if(!b||typeof b.body!=="string"||!b.body.trim()||b.body.length>1000)return fail("Message invalide.");
 const r=await result.a.client.rpc("post_edition_chat",{p_conductor:params.conductorId,p_author:result.a.userId,p_body:b.body});
 if(r.error)return fail(r.error.code==="23514"?r.error.message:"Envoi impossible.",r.error.code==="23514"?409:503);
 return NextResponse.json({sent:true},{status:201,headers:{"Cache-Control":"private,no-store"}});
}