import {NextResponse} from "next/server";
import {authorizeProduction} from "@/lib/admin-api";
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const headers={"Cache-Control":"private,no-store"};
const fail=(error:string,status=400)=>NextResponse.json({error},{status,headers});
export async function GET(request:Request,{params}:{params:{conductorId:string}}){
 const a=await authorizeProduction(request,"writing");if("response" in a)return a.response;
 if(!uuid.test(params.conductorId))return fail("Conducteur invalide.");
 const version=new URL(request.url).searchParams.get("version");
 const base=a.client.from("production_conductor_versions");
 if(version){
  if(!uuid.test(version))return fail("Version invalide.");
  const r=await base.select("id,version_number,change_note,created_at,snapshot").eq("conductor_id",params.conductorId).eq("id",version).maybeSingle();
  if(r.error)return fail("Version indisponible.",503);if(!r.data)return fail("Version introuvable.",404);
  return NextResponse.json({version:r.data},{headers});
 }
 const r=await base.select("id,version_number,change_note,created_at,created_by").eq("conductor_id",params.conductorId).order("version_number",{ascending:false}).limit(100);
 if(r.error)return fail("Historique indisponible.",503);
 return NextResponse.json({versions:r.data??[]},{headers});
}
export async function POST(request:Request,{params}:{params:{conductorId:string}}){
 const a=await authorizeProduction(request,"writing");if("response" in a)return a.response;
 if(!uuid.test(params.conductorId))return fail("Conducteur invalide.");
 const b=await request.json().catch(()=>null);
 if(!b||typeof b.note!=="string"||!b.note.trim()||b.note.length>300)return fail("Indiquez le motif de sauvegarde (300 caractères maximum).");
 const r=await a.client.rpc("capture_tv_conductor_version",{p_edition:params.conductorId,p_actor:a.userId,p_note:b.note});
 if(r.error||!r.data||typeof r.data.version_number!=="number")return fail(r.error?.code==="23514"?r.error.message:"Sauvegarde de la version impossible.",409);
 return NextResponse.json({version:r.data.version_number},{status:201,headers});
}