import {createHash} from "node:crypto";
import {createClient} from "@supabase/supabase-js";
import {NextResponse} from "next/server";
export const dynamic="force-dynamic";export const runtime="nodejs";
const headers={"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};
const fail=(error:string,status:number)=>NextResponse.json({error},{status,headers});
export async function GET(request:Request,{params}:{params:{action:string}}){
 const action=params.action;if(action!=="heartbeat"&&action!=="rundown")return fail("Unsupported operation",404);
 const token=request.headers.get("authorization")?.match(/^Bearer (tvag_[a-f0-9]{64})$/)?.[1];
 if(!token)return fail("Unauthorized",401);
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!key)return fail("Unavailable",503);
 const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 const r=await db.rpc("read_tv_gateway",{p_hash:createHash("sha256").update(token).digest("hex"),p_action:action});
 if(r.error||!r.data)return fail("Unavailable",503);
 if(r.data.status==="denied")return fail("Unauthorized",401);
 if(r.data.status==="rate")return fail("Rate limited",429);
 if(r.data.status==="not_ready")return fail("Edition unavailable",409);
 if(r.data.status!=="ok")return fail("Unavailable",503);
 return NextResponse.json(r.data,{headers});
}