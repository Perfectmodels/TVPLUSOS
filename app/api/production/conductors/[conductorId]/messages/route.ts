import { NextResponse } from "next/server";
import { authorizeProduction } from "@/lib/admin-api";
import { canAccessProductionModule } from "@/lib/production";
import { responsibleMemberFor, assignmentFilter } from "@/lib/staff-account";
import { hasBusinessRole } from "@/lib/types";
export const dynamic="force-dynamic";
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export async function GET(request:Request,{params}:{params:{conductorId:string}}){
 const auth=await authorizeProduction(request,["writing","presenter","overview","timeline"]);
 if("response" in auth)return auth.response;
 const id=params.conductorId;
 if(!UUID.test(id))return NextResponse.json({error:"Conducteur introuvable."},{status:404});
 const db=auth.client;
 const {data:edition,error}=await db.from("production_conductors").select("id").eq("id",id).is("archived_at",null).maybeSingle();
 if(error)return NextResponse.json({error:error.message},{status:500});
 if(!edition)return NextResponse.json({error:"Conducteur introuvable."},{status:404});
 const manager=auth.appRole==="admin"||(["president_directeur_general","directeur_information","redacteur_en_chef","chef_edition"] as const).some(role=>hasBusinessRole(auth.roleMetiers,role));
 if(auth.presentedIds?.includes(id)===false || !manager&&!canAccessProductionModule(auth.appRole,auth.roleMetiers,"presenter",auth.deniedModules)&&(hasBusinessRole(auth.roleMetiers,"journaliste")||hasBusinessRole(auth.roleMetiers,"correspondant"))){
  const member=await responsibleMemberFor(auth).catch(()=>undefined);
  if(member===undefined)return NextResponse.json({error:"Liaison du personnel indisponible."},{status:503});
  const assigned=await db.from("production_subjects").select("id").eq("conductor_id",id).or(assignmentFilter(auth.userId,member)).is("archived_at",null).limit(1);
  if(assigned.error)return NextResponse.json({error:assigned.error.message},{status:500});
  if(!assigned.data?.length)return NextResponse.json({error:"Accès à cette édition refusé."},{status:403});
 }
 const {data,error:readError}=await db.rpc("read_tv_audience",{p_edition:id,p_list:false});
 if(readError||!Array.isArray(data?.messages))return NextResponse.json({error:"Lecture des réactions indisponible."},{status:503});
 return NextResponse.json({messages:data.messages},{headers:{"Cache-Control":"private, no-store"}});
}
