import {NextResponse} from "next/server";
import {authorizeUser} from "@/lib/admin-api";
import {isRoleKey} from "@/lib/types";
const headers={"Cache-Control":"private,no-store"};
const fail=(error:string,status=400)=>NextResponse.json({error},{status,headers});
const uuid=(s:unknown):s is string=>typeof s==="string"&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(s);
export const dynamic="force-dynamic";
export async function GET(request:Request){
 const a=await authorizeUser(request);if("response" in a)return a.response;
 if(a.appRole!=="admin"&&a.appRole!=="rh")return fail("Accès RH requis.",403);
 const q=new URL(request.url).searchParams,id=q.get("id"),member=q.get("member");
 if(id||member){
  if(!uuid(id||member))return fail("Référence invalide.");
  let query=a.client.from("staff_registration_requests").select("*").eq("declaration_version",2);
  query=id?query.eq("id",id):query.eq("member_id",member).eq("status","approved").order("reviewed_at",{ascending:false}).limit(1);
  const r=await query.maybeSingle();if(r.error||!r.data)return fail("Dossier introuvable.",404);
  const link=r.data.account_id?await a.client.from("staff_account_links").select("member_id").eq("account_id",r.data.account_id).maybeSingle():null;
  if(link?.error)return fail("Association indisponible.",503);
  return NextResponse.json({request:r.data,linkedMemberId:link?.data?.member_id??null},{headers});
 }
 const status=q.get("status")??"pending";if(!["pending","approved","rejected"].includes(status))return fail("Statut invalide.");
 const page=Number(q.get("page")??1);if(!Number.isInteger(page)||page<1||page>10000)return fail("Page invalide.");
 const statuses=["pending","approved","rejected"] as const;
 const [r,...counts]=await Promise.all([a.client.from("staff_registration_requests").select("id,name,email,phone,requested_role,status,submitted_at,reviewed_at,member_id,account_id",{count:"exact"}).eq("declaration_version",2).eq("status",status).order("submitted_at",{ascending:false}).order("id").range((page-1)*50,page*50-1),...statuses.map(s=>a.client.from("staff_registration_requests").select("id",{count:"exact",head:true}).eq("declaration_version",2).eq("status",s))]);
 if(r.error||counts.some(x=>x.error))return fail("Demandes indisponibles.",503);
 return NextResponse.json({requests:r.data??[],total:r.count??0,counts:Object.fromEntries(statuses.map((s,i)=>[s,counts[i].count??0]))},{headers});
}
export async function POST(request:Request){
 const a=await authorizeUser(request);if("response" in a)return a.response;
 if(a.appRole!=="admin"&&a.appRole!=="rh")return fail("Accès RH requis.",403);
 const b=await request.json().catch(()=>null);
 if(!b||!uuid(b.id)||typeof b.approve!=="boolean"||(b.approve&&(!isRoleKey(b.role)||(!uuid(b.memberId)&&b.create!==true)||(uuid(b.memberId)&&b.create===true))))return fail("Décision invalide.");
 const r=await a.client.rpc("review_staff_dossier",{p_id:b.id,p_actor:a.userId,p_approve:b.approve,p_role:b.approve?b.role:null,p_member:b.approve&&uuid(b.memberId)?b.memberId:null,p_create:b.approve&&b.create===true});
 if(r.error)return fail(r.error.code==="23514"?r.error.message:"Décision impossible.",409);
 return NextResponse.json({ok:true,memberId:r.data},{headers});
}
