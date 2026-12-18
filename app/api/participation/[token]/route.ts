import {createClient} from "@supabase/supabase-js";
import {NextResponse} from "next/server";
export const dynamic="force-dynamic";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const fail=(error:string,status:number)=>NextResponse.json({error},{status,headers:{"Cache-Control":"no-store"}});
function db(){const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;return url&&key?createClient(url,key,{global:{fetch:(url,init)=>fetch(url,{...init,cache:"no-store"})},auth:{persistSession:false,autoRefreshToken:false}}):null}
export async function GET(_request:Request,{params}:{params:{token:string}}){
 const client=db();if(!client)return fail("Service temporairement indisponible.",503);
 if(!uuid.test(params.token))return fail("Lien de participation invalide.",404);
 const l=await client.from("production_audience_links").select("conductor_id").eq("token",params.token).eq("enabled",true).gt("expires_at",new Date().toISOString()).maybeSingle();
 if(l.error)return fail("Service temporairement indisponible.",503);
 if(!l.data)return fail("Cette participation est terminée.",404);
 const c=await client.from("production_conductors").select("name,air_date").eq("id",l.data.conductor_id).is("archived_at",null).maybeSingle();
 if(c.error)return fail("Service temporairement indisponible.",503);
 if(!c.data)return fail("Émission indisponible.",404);
 return NextResponse.json({name:c.data.name.split(" · ")[0],date:c.data.air_date},{headers:{"Cache-Control":"no-store"}});
}
export async function POST(request:Request,{params}:{params:{token:string}}){
 const client=db();if(!client)return fail("Service temporairement indisponible.",503);
 if(!uuid.test(params.token))return fail("Lien invalide.",404);
 if(!request.headers.get("content-type")?.startsWith("application/json"))return fail("Format invalide.",415);
 const raw=await request.text();if(raw.length>8000)return fail("Message trop long.",413);
 let b;try{b=JSON.parse(raw)}catch{return fail("Formulaire invalide.",400)}
 if(!b||typeof b!=="object"||Array.isArray(b)||b.website)return fail("Formulaire invalide.",400);
 const get=(v:unknown)=>typeof v==="string"?v.trim():"";
 const name=get(b.name),recipient=get(b.recipient),body=get(b.body);
 if(name.length>120||recipient.length>120||body.length>1000)return fail("Vérifiez la longueur de vos champs.",400);
 let signup=null;
 if(b.signup?.consent===true){
  const firstName=get(b.signup.firstName),age=Number(b.signup.age),sex=get(b.signup.sex),whatsapp=get(b.signup.whatsapp).replace(/[\s()-]/g,"");
  if(!firstName||firstName.length>80||!Number.isInteger(age)||age<18||age>120||!["","femme","homme","autre"].includes(sex)||!/^\+[1-9][0-9]{7,14}$/.test(whatsapp))return fail("Vérifiez le prénom, l’âge (18 ans minimum) et le numéro WhatsApp international.",400);
  signup={firstName,age,sex,whatsapp,consent:true};
 }
 if(!body&&!signup)return fail("Écrivez un message ou choisissez de vous inscrire à l’actualité.",400);
 const requestId=b.requestId??crypto.randomUUID();
 if(typeof requestId!=="string"||!uuid.test(requestId))return fail("Référence invalide.",400);
 const {data,error}=await client.rpc("submit_tv_reaction",{p_request:requestId,p_token:params.token,p_name:name,p_recipient:recipient,p_body:body,p_signup:signup});
 if(error)return fail("Envoi temporairement indisponible. Réessayez.",503);
 if(data==="closed")return fail("Cette participation est terminée.",410);
 if(data==="rate")return fail("Trop de messages reçus. Réessayez dans une minute.",429);
 if(body?!uuid.test(data):data!=="signup")return fail("Vérifiez les informations saisies.",400);
 return NextResponse.json({success:true,receipt:body?data:null},{status:201,headers:{"Cache-Control":"no-store"}});
}
