import {activateAudience} from "@/lib/edition-audience";
import {NextResponse} from "next/server";
import QRCode from "qrcode";
import {authorizeProduction} from "@/lib/admin-api";
export const dynamic="force-dynamic";
export async function POST(request:Request){
 const b=await request.json().catch(()=>null);
 if(!b||typeof b.edition!=="string"||!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(b.edition)||!["open","close","read"].includes(b.action))return NextResponse.json({error:"Édition ou action invalide."},{status:400});
 const auth=await authorizeProduction(request,b.action==="read"?["writing","presenter"]:"writing");if("response" in auth)return auth.response;
 if(auth.presentedIds?.includes(b.edition)===false)return NextResponse.json({error:"Édition non attribuée."},{status:403});
 const c=await auth.client.from("production_conductors").select("id,air_date").eq("id",b.edition).is("archived_at",null).maybeSingle();
 if(c.error||!c.data)return NextResponse.json({error:"Édition introuvable."},{status:404});
 if(b.action==="close"){
  const r=await auth.client.from("production_audience_links").update({enabled:false}).eq("conductor_id",b.edition);
  return NextResponse.json(r.error?{error:"Fermeture impossible."}:{closed:true},{status:r.error?500:200});
 }
 const r=b.action==="read"?await auth.client.from("production_audience_links").select("token,expires_at").eq("conductor_id",b.edition).eq("enabled",true).gt("expires_at",new Date().toISOString()).maybeSingle():await activateAudience(auth.client,b.edition,c.data.air_date);
 if(!r.error&&!r.data)return NextResponse.json({closed:true});
 if(r.error||!r.data)return NextResponse.json({error:"Création du lien impossible."},{status:500});
 const path="/participer/"+r.data.token,url="https://www.tvplusaos.com"+path;
 // Stable, local QR generation; no external service receives the participation token.
 const qrPng=b.includeQr===true?await QRCode.toDataURL(url,{width:1024,margin:4,errorCorrectionLevel:"M",color:{dark:"#000000",light:"#FFFFFF"}}).catch(()=>null):undefined;
 return NextResponse.json({path,url,expiresAt:r.data.expires_at,...(b.includeQr===true?{qrPng}:{} )},{headers:{"Cache-Control":"private, no-store"}});
}
