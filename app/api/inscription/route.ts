import {createClient} from "@supabase/supabase-js";
import {NextResponse} from "next/server";
import {isRoleKey} from "@/lib/types";
const headers={"Cache-Control":"no-store"};
const fail=(error:string,status=400)=>NextResponse.json({error},{status,headers});
export async function POST(request:Request){
 const raw=await request.text();if(raw.length>4096)return fail("Demande trop longue.",413);
 let b;try{b=JSON.parse(raw)}catch{return fail("Demande invalide.")}
 if(!b||typeof b!=="object"||Array.isArray(b))return fail("Demande invalide.");
 if(b.website)return NextResponse.json({received:true},{status:202,headers});
 if(typeof b.name!=="string"||b.name.trim().length<2||b.name.trim().length>120||typeof b.email!=="string"||b.email.length>320||!/^\S+@[^\s@]+\.[^\s@]+$/.test(b.email)||b.email.split("@").length!==2||typeof b.phone!=="string"||b.phone.length>40||!isRoleKey(b.role)||b.consent!==true)return fail("Vérifiez les informations et acceptez le traitement de la demande.");
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!key)return fail("Service indisponible.",503);
 const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 const r=await db.rpc("submit_staff_registration",{p_name:b.name,p_email:b.email,p_phone:b.phone,p_role:b.role});
 if(r.error)return fail("Demande non confirmée. Réessayez ultérieurement.",503);
 if(r.data==="rate")return fail("Trop de demandes reçues. Réessayez plus tard.",429);
 return NextResponse.json({received:true},{status:202,headers});
}