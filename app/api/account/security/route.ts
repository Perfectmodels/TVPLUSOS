import {authorizeUser} from "@/lib/admin-api";
import {NextResponse} from "next/server";
import {validAccountPassword,ACCOUNT_PASSWORD_HINT} from "@/lib/account-password";
export async function GET(req:Request){
 const a=await authorizeUser(req,true);if("response" in a)return a.response;
 return NextResponse.json({change:!!a.changeRequired},{headers:{"Cache-Control":"no-store"}});
}
export async function POST(req:Request){
 const a=await authorizeUser(req,true);if("response" in a)return a.response;
 const b=await req.json().catch(()=>null);
 if(!a.changeRequired||!validAccountPassword(b?.password))return NextResponse.json({error:ACCOUNT_PASSWORD_HINT},{status:400});
 const r=await fetch(process.env.NEXT_PUBLIC_SUPABASE_URL+"/auth/v1/user",{
  method:"PUT",cache:"no-store",headers:{apikey:(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY??process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)!,
  Authorization:req.headers.get("authorization")!,"Content-Type":"application/json"},body:JSON.stringify({password:b.password})});
 if(!r.ok)return NextResponse.json({error:"Choisissez un mot de passe différent et suffisamment robuste."},{status:400});
 const result=await a.client.from("tv_account_controls").update({force_change:false}).eq("account_id",a.userId);
 if(result.error)return NextResponse.json({error:"Mot de passe changé, validation du profil impossible."},{status:503});
 await a.client.from("activity_log").insert({actor_id:a.userId,entity_id:a.userId,role_key:"administration",action:"update",summary:"Changement du mot de passe à la première connexion"});
 return NextResponse.json({ok:true});
}
