import {NextResponse} from "next/server";
import {authorizeProduction} from "@/lib/admin-api";
import {canManageEditorial} from "@/lib/editorial";
export const dynamic="force-dynamic";
export const maxDuration=45;
export async function GET(request:Request){
 const a=await authorizeProduction(request,"editorial");if("response" in a)return a.response;
 const r=await a.client.from("watch_collection_state").select("last_started_at,last_finished_at,last_result").eq("id",1).maybeSingle();
 if(r.error)return NextResponse.json({error:"État de collecte indisponible."},{status:503});
 return NextResponse.json({state:r.data,canCollect:canManageEditorial(a.appRole,a.roleMetiers)},{headers:{"Cache-Control":"private,no-store"}});
}
export async function POST(request:Request){
 const a=await authorizeProduction(request,"editorial");if("response" in a)return a.response;
 if(!canManageEditorial(a.appRole,a.roleMetiers))return NextResponse.json({error:"Collecte réservée aux responsables éditoriaux."},{status:403});
 const s=await a.client.from("watch_collection_state").select("secret").eq("id",1).single();
 if(s.error||!s.data)return NextResponse.json({error:"Collecte non configurée."},{status:503});
 try{const r=await fetch(process.env.NEXT_PUBLIC_SUPABASE_URL+"/functions/v1/tvplus-watch-collector",{method:"POST",headers:{Authorization:"Bearer "+s.data.secret},cache:"no-store",signal:AbortSignal.timeout(30000)});
 if(!r.ok)return NextResponse.json({error:r.status===429?"Une collecte a été lancée récemment (intervalle de protection : 10 minutes).":"Collecte indisponible. Vérifiez l’état des sources."},{status:r.status===429?429:502});
 return NextResponse.json(await r.json(),{headers:{"Cache-Control":"private,no-store"}});
 }catch{return NextResponse.json({error:"Collecte non confirmée. Vérifiez son état avant de relancer."},{status:502});}
}