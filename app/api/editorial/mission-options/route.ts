import {NextResponse} from "next/server";
import {authorizeProduction} from "@/lib/admin-api";
import {canManageEditorial} from "@/lib/editorial";
import {readKind,requiresResponsible} from "@/lib/rundown";
import {isSubjectType} from "@/lib/production";
const headers={"Cache-Control":"private,no-store"};
const fail=(error:string,status=400)=>NextResponse.json({error},{status,headers});
export async function GET(request:Request){
 const a=await authorizeProduction(request,"editorial",["tasks","writing","timeline"]);if("response" in a)return a.response;
 if(!canManageEditorial(a.appRole,a.roleMetiers))return fail("Accès réservé à la rédaction en chef.",403);
 const edition=new URL(request.url).searchParams.get("edition");
 if(!edition){
 const r=await a.client.from("production_conductors").select("id,name,air_date").is("archived_at",null).not("workflow_state","in","(clos,archive)").order("air_date",{ascending:false}).limit(100);
 if(r.error)return fail("Éditions indisponibles.",503);return NextResponse.json({editions:r.data??[]},{headers});
 }
 if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(edition))return fail("Édition invalide.");
 const c=await a.client.from("production_conductors").select("id").eq("id",edition).is("archived_at",null).not("workflow_state","in","(clos,archive)").maybeSingle();
 if(c.error||!c.data)return fail("Édition indisponible.",404);
 const r=await a.client.from("production_subjects").select("id,title,angle,subject_type,responsible_member_id,responsible_name,editorial_event_id").eq("conductor_id",edition).is("archived_at",null).order("position").limit(500);
 if(r.error)return fail("Séquences indisponibles.",503);
 const rows=(r.data??[]).filter(s=>isSubjectType(s.subject_type)&&requiresResponsible(readKind(s.title,s.subject_type)));
 const ids=[...new Set(rows.flatMap(s=>s.responsible_member_id?[s.responsible_member_id]:[]))];
 const links=ids.length?await a.client.from("staff_account_links").select("member_id,account_id").in("member_id",ids):{data:[],error:null};
 if(links.error)return fail("Liaisons du personnel indisponibles.",503);
 const map=new Map<string,string>((links.data??[]).map(l=>[l.member_id,l.account_id]));
 return NextResponse.json({subjects:rows.map(s=>({...s,accountId:s.responsible_member_id?map.get(s.responsible_member_id)??null:null}))},{headers});
}