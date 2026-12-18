import { NextResponse } from "next/server";
import { authorizeProduction } from "@/lib/admin-api";
export const dynamic="force-dynamic";
export async function GET(request:Request){
 const auth=await authorizeProduction(request,["overview","writing","presenter"]);
 if("response" in auth)return auth.response;
 const id=new URL(request.url).searchParams.get("edition")||auth.presentedIds?.[0]||null;
 if(auth.presentedIds&&(!id||!auth.presentedIds.includes(id)))return NextResponse.json({messages:[],editions:[],alerts:[]});
 if(id&&!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id))return NextResponse.json({error:"Édition invalide."},{status:400});
 const db=auth.client;
 const alertsQuery=db.from("production_alerts").select("id,title,detail,severity").eq("status","active");
 const [feed,alerts]=await Promise.all([
  db.rpc("read_tv_audience",{p_edition:id||null,p_list:!auth.presentedIds}),
  (id?alertsQuery.or("conductor_id.is.null,conductor_id.eq."+id):alertsQuery.is("conductor_id",null)).order("created_at",{ascending:false}).limit(100)
 ]);
 if(feed.error||!Array.isArray(feed.data?.messages)||alerts.error)return NextResponse.json({error:"Réactions ou alertes indisponibles."},{status:503});
 return NextResponse.json({...feed.data,alerts:alerts.data??[],messagesUnavailable:false},{headers:{"Cache-Control":"private, no-store"}});
}
