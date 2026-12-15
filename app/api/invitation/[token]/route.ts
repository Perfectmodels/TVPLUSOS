import {createClient} from "@supabase/supabase-js";
import {NextResponse} from "next/server";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"no-store","X-Robots-Tag":"noindex, nofollow","Referrer-Policy":"no-referrer"};
const fail=(error:string,status=400)=>NextResponse.json({error},{status,headers});
function db(){const u=process.env.NEXT_PUBLIC_SUPABASE_URL,k=process.env.SUPABASE_SERVICE_ROLE_KEY;return u&&k?createClient(u,k,{auth:{persistSession:false,autoRefreshToken:false}}):null}
const valid=(token:string)=>/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(token);
export async function GET(_request:Request,{params}:{params:{token:string}}){
 const client=db();if(!client)return fail("Service indisponible.",503);
 if(!valid(params.token))return fail("Invitation indisponible.",404);
 const l=await client.from("production_guest_invitation_links").select("guest_id,expires_at,response").eq("token",params.token).gt("expires_at",new Date().toISOString()).maybeSingle();
 if(l.error)return fail("Service indisponible.",503);if(!l.data)return fail("Lien expiré ou invalide.",410);
 const g=await client.from("production_guests").select("name,show_name,air_date,stage").eq("id",l.data.guest_id).is("archived_at",null).maybeSingle();
 if(g.error)return fail("Service indisponible.",503);if(!g.data)return fail("Invitation indisponible.",404);
 return NextResponse.json({name:g.data.name,show:g.data.show_name,date:g.data.air_date,response:l.data.response==="pending"&&g.data.stage!=="invite_sent"?"closed":l.data.response},{headers});
}
export async function POST(request:Request,{params}:{params:{token:string}}){
 const client=db();if(!client)return fail("Service indisponible.",503);if(!valid(params.token))return fail("Invitation indisponible.",404);
 const b=await request.json().catch(()=>null);if(!b||typeof b.confirm!=="boolean")return fail("Réponse invalide.");
 const r=await client.rpc("respond_guest_confirmation",{p_token:params.token,p_confirm:b.confirm});
 if(r.error)return fail("Enregistrement impossible.",503);
 if(r.data!=="confirmed"&&r.data!=="declined")return fail("Invitation expirée ou clôturée.",410);
 return NextResponse.json({response:r.data},{headers});
}