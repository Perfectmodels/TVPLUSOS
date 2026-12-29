import { NextResponse } from "next/server";
import { authorizeProduction } from "@/lib/admin-api";
import { canManageEditorial } from "@/lib/editorial";
import { WATCH_HISTORY_PAGE_SIZE,WATCH_ROW_SELECT,visibleWatchRow,watchPageParams } from "@/lib/watch-history";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store"};

export async function GET(request:Request){
 const auth=await authorizeProduction(request,"editorial");
 if("response" in auth)return auth.response;
 let params:ReturnType<typeof watchPageParams>;
 try{params=watchPageParams(request.url)}catch(e){return NextResponse.json({error:e instanceof Error?e.message:"Recherche invalide."},{status:400,headers});}
 let q=auth.client.from("editorial_watch_items").select(
  WATCH_ROW_SELECT,{count:"exact"}
 ).is("archived_at",null);
 if(params.q)q=q.ilike("title","%"+params.q+"%");
 if(params.status)q=q.eq("status",params.status);
 const offset=(params.page-1)*WATCH_HISTORY_PAGE_SIZE;
 const rows=await q.order("detected_at",{ascending:false}).order("id",{ascending:false}).order("created_at",{ascending:false,referencedTable:"verifications"}).range(offset,offset+WATCH_HISTORY_PAGE_SIZE-1);
 if(rows.error||rows.count===null)return NextResponse.json({error:"Historique de veille indisponible."},{status:503,headers});
 const manager=canManageEditorial(auth.appRole,auth.roleMetiers);
 return NextResponse.json({watchItems:(rows.data??[]).map(item=>visibleWatchRow(item,manager)),page:params.page,pageSize:WATCH_HISTORY_PAGE_SIZE,total:rows.count,hasMore:offset+WATCH_HISTORY_PAGE_SIZE<rows.count},{headers});
}

// Editorial news intake remains automatic.
export async function POST() {
  return NextResponse.json({ error: "La veille est exclusivement automatique. Les actualités détectées apparaissent dans « En attente »." }, { status: 405, headers: { Allow: "GET" } });
}
