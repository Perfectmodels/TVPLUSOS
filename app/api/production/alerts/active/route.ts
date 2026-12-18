import {NextResponse} from "next/server";
import {authorizeProduction} from "@/lib/admin-api";
export const dynamic="force-dynamic";
export async function GET(request:Request){
 const auth=await authorizeProduction(request,["overview","timeline","presenter"]);
 if("response" in auth)return auth.response;
 const {data,error}=await auth.client.from("production_alerts").select("id,title,detail,severity,created_at").eq("status","active").is("conductor_id",null).order("created_at",{ascending:false}).limit(30);
 if(error)return NextResponse.json({error:error.message},{status:500});
 return NextResponse.json({alerts:data??[]},{headers:{"Cache-Control":"private,no-store"}});
}
