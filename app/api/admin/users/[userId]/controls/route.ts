import {authorizeAdmin} from "@/lib/admin-api";
import {NextResponse} from "next/server";
import {withActionFeedback} from "@/lib/server-action-feedback";
type Context={params:{userId:string}};
export async function GET(req:Request,{params}:Context){
 const a=await authorizeAdmin(req);if("response" in a)return a.response;
 const r=await a.client.from("activity_log").select("id,summary,created_at").eq("entity_id",params.userId).order("created_at",{ascending:false}).limit(50);
 return NextResponse.json(r.error?{error:"Historique indisponible."}:{items:r.data},{status:r.error?503:200,headers:{"Cache-Control":"no-store"}});
}
async function disconnect(req:Request,{params}:Context){
 const a=await authorizeAdmin(req);if("response" in a)return a.response;
 const id=params.userId;
 if(id===a.userId||(await req.json().catch(()=>null))?.action!=="disconnect")return NextResponse.json({error:"Action refusée."},{status:403});
 const r=await a.client.from("tv_account_controls").upsert({account_id:id,disconnect_at:new Date().toISOString()},{onConflict:"account_id",defaultToNull:false});
 if(r.error)return NextResponse.json({error:"Déconnexion impossible."},{status:503});
 const audit=await a.client.from("activity_log").insert({actor_id:a.userId,entity_id:id,role_key:"administration",action:"update",summary:"Déconnexion des sessions TV+ AOS"});
 return NextResponse.json({ok:true,auditWarning:!!audit.error});
}
export const POST=withActionFeedback(disconnect,()=>"Sessions TV+ AOS déconnectées");
