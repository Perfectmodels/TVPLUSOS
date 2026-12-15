import {NextResponse} from "next/server";
import {authorizeProduction} from "@/lib/admin-api";
export const dynamic="force-dynamic";
export async function POST(request:Request){
 const auth=await authorizeProduction(request,"writing");if("response" in auth)return auth.response;
 const b=await request.json().catch(()=>null);
 if(!b||typeof b.edition!=="string"||!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(b.edition)||!["open","close"].includes(b.action))return NextResponse.json({error:"Édition ou action invalide."},{status:400});
 const c=await auth.client.from("production_conductors").select("id").eq("id",b.edition).is("archived_at",null).maybeSingle();
 if(c.error||!c.data)return NextResponse.json({error:"Édition introuvable."},{status:404});
 if(b.action==="close"){
  const r=await auth.client.from("production_audience_links").update({enabled:false}).eq("conductor_id",b.edition);
  return NextResponse.json(r.error?{error:"Fermeture impossible."}:{closed:true},{status:r.error?500:200});
 }
 const r=await auth.client.from("production_audience_links").upsert({conductor_id:b.edition,enabled:true,expires_at:new Date(Date.now()+48*3600000).toISOString()},{onConflict:"conductor_id"}).select("token,expires_at").single();
 if(r.error)return NextResponse.json({error:"Création du lien impossible."},{status:500});
 return NextResponse.json({path:"/participer/"+r.data.token,expiresAt:r.data.expires_at},{headers:{"Cache-Control":"no-store"}});
}
