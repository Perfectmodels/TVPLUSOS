import { NextResponse } from "next/server";
import {canAccessAntennaDesk} from "@/lib/antenna-access";
import { authorizeProduction } from "@/lib/admin-api";
export const dynamic="force-dynamic";
export async function GET(request:Request){
 const auth=await authorizeProduction(request,["writing","presenter"]);if("response" in auth)return auth.response;
 if(!canAccessAntennaDesk(auth.appRole,auth.roleMetiers,"public",auth.deniedModules))return NextResponse.json({error:"Accès réservé au présentateur et aux responsables éditoriaux."},{status:403});
 if("response" in auth)return auth.response;
 const id=new URL(request.url).searchParams.get("edition");
 if(id&&!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id))return NextResponse.json({error:"Édition invalide."},{status:400});
 const db=auth.client;
 let messages=db.from("production_public_messages").select("id,name,recipient,body,created_at",{count:"exact"}).order("created_at",{ascending:false}).limit(100);
 if(id)messages=messages.eq("conductor_id",id);
 const [e,a,m]=await Promise.all([db.from("production_conductors").select("id,name,air_date").is("archived_at",null).order("air_date",{ascending:false}).limit(100),db.from("production_alerts").select("id,title,detail,severity").eq("status","active").order("created_at",{ascending:false}).limit(100),messages]);
 if(e.error||a.error)return NextResponse.json({error:e.error?.message??a.error?.message},{status:500});
 return NextResponse.json({editions:e.data??[],alerts:a.data??[],messages:m.data??[],messageCount:m.error?null:m.count,messagesUnavailable:!!m.error});
}
