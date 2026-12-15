import {createHash,createHmac,randomUUID,timingSafeEqual} from "node:crypto";
import {createClient} from "@supabase/supabase-js";
import {NextRequest,NextResponse} from "next/server";
export const dynamic="force-dynamic";
export const runtime="nodejs";
const headers={"Cache-Control":"no-store","X-Robots-Tag":"noindex, nofollow","Referrer-Policy":"no-referrer"};
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const fail=(error:string,status=400)=>NextResponse.json({error},{status,headers});
function db(){const u=process.env.NEXT_PUBLIC_SUPABASE_URL,k=process.env.SUPABASE_SERVICE_ROLE_KEY;return u&&k?createClient(u,k,{auth:{persistSession:false,autoRefreshToken:false}}):null;}
const cookie=(token:string)=>"tvpoll_"+token.replace(/-/g,"");
const sign=(token:string,id:string,secret:string)=>createHmac("sha256",secret).update("tvplus-voter:"+token+":"+id).digest("hex");
function voter(req:NextRequest,token:string,secret:string){const raw=req.cookies.get(cookie(token))?.value??"";const [id,sig]=raw.split(".");if(!uuid.test(id)||!sig||!/^[a-f0-9]{64}$/.test(sig))return null;return timingSafeEqual(Buffer.from(sig,"hex"),Buffer.from(sign(token,id,secret),"hex"))?id:null;}
export async function GET(request:NextRequest,{params}:{params:{token:string}}){
 const token=params.token,secret=process.env.GUEST_QR_SECRET,client=db();if(!client||!secret||secret.length<32)return fail("Sondage indisponible.",503);if(!uuid.test(token))return fail("Sondage introuvable.",404);
 const poll=await client.from("production_polls").select("id,status").eq("token",token).in("status",["open","closed"]).maybeSingle();
 if(poll.error)return fail("Sondage indisponible.",503);if(!poll.data)return fail("Sondage introuvable ou pas encore ouvert.",404);
 const r=await client.rpc("production_poll_results",{p_poll:poll.data.id});if(r.error||!r.data)return fail("Résultats indisponibles.",503);
 const previous=voter(request,token,secret),id=previous??randomUUID();
 const voted=previous?await client.from("production_poll_votes").select("poll_id").eq("poll_id",poll.data.id).eq("voter_hash",createHash("sha256").update(token+":"+id).digest("hex")).maybeSingle():null;
 if(voted?.error)return fail("Vote indisponible.",503);
 const response=NextResponse.json({...r.data,voted:!!voted?.data},{headers});
 if(!previous)response.cookies.set(cookie(token),id+"."+sign(token,id,secret),{httpOnly:true,secure:true,sameSite:"lax",path:"/api/sondage/"+token,maxAge:7*86400});
 return response;
}
export async function POST(request:NextRequest,{params}:{params:{token:string}}){
 const token=params.token,secret=process.env.GUEST_QR_SECRET,client=db();if(!client||!secret||secret.length<32)return fail("Sondage indisponible.",503);if(!uuid.test(token))return fail("Sondage introuvable.",404);
 const id=voter(request,token,secret);if(!id)return fail("Rechargez la page de vote avant de participer.",409);
 const b=await request.json().catch(()=>null);if(!b||typeof b.candidateId!=="string"||!uuid.test(b.candidateId))return fail("Choix invalide.");
 const r=await client.rpc("record_production_vote",{p_token:token,p_candidate:b.candidateId,p_voter_hash:createHash("sha256").update(token+":"+id).digest("hex")});
 if(r.error)return fail("Vote non confirmé.",503);
 if(r.data==="already")return fail("Un vote est déjà enregistré pour ce navigateur.",409);
 if(r.data==="rate")return fail("Trop de votes reçus. Réessayez.",429);
 if(r.data==="closed")return fail("Sondage clôturé.",410);
 if(r.data!=="ok")return fail("Choix invalide.");
 return NextResponse.json({ok:true},{status:201,headers});
}