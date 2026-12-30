import {NextResponse} from "next/server";
import {authorizeUser,type AdminContext} from "@/lib/admin-api";
import {receptionAccess} from "@/lib/reception-access";
import {workDay} from "@/lib/newsroom";
const headers={"Cache-Control":"private,no-store"};
const fail=(error:string,status=400)=>NextResponse.json({error},{status,headers});
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
function validDay(v:unknown):v is string{return typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+"T12:00:00Z"))&&new Date(v+"T12:00:00Z").toISOString().slice(0,10)===v}
const cols="id,visit_day,visitor_name,organization,purpose,host_name,host_member_id,appointment_time,status,created_at,arrived_at,departed_at";
async function allowed(request:Request,write=false):Promise<(AdminContext&{permissions:{read:boolean;write:boolean}})|{response:NextResponse}>{
 const a=await authorizeUser(request);if("response" in a)return a;
 try{const p=await receptionAccess(a);if(write?!p.write:!p.read)return {response:fail("Accès réservé au service d’accueil administratif.",403)};return {...a,permissions:p}}
 catch{return {response:fail("Habilitation accueil indisponible.",503)}}
}
export async function GET(request:Request){
 const a=await allowed(request);if("response" in a)return a.response;
 const date=new URL(request.url).searchParams.get("date")||workDay();if(!validDay(date))return fail("Date invalide.");
 const q=a.client.from("administrative_visits").select(cols);
 const [visits,hosts]=await Promise.all([
  (date===workDay()?q.or("visit_day.eq."+date+",status.eq.present"):q.eq("visit_day",date)).order("created_at",{ascending:false}).limit(500),
  a.permissions.write?a.client.from("membres").select("id,nom").eq("statut","actif").order("nom").limit(1000):Promise.resolve({data:[],error:null})
 ]);
 if(visits.error||hosts.error)return fail("Registre d’accueil indisponible.",503);
 return NextResponse.json({day:date,today:workDay(),visits:visits.data,hosts:hosts.data,canWrite:a.permissions.write},{headers});
}
export async function POST(request:Request){
 const a=await allowed(request,true);if("response" in a)return a.response;
 const b=await request.json().catch(()=>null);
 if(!b||!validDay(b.day)||typeof b.name!=="string"||typeof b.organization!=="string"||typeof b.purpose!=="string"||typeof b.hostId!=="string"||!uuid.test(b.hostId)||!["appointment","walkin"].includes(b.mode))return fail("Informations de visite invalides.");
 const name=b.name.trim(),organization=b.organization.trim(),purpose=b.purpose.trim(),today=workDay();
 if(name.length<2||name.length>120||organization.length>160||purpose.length<2||purpose.length>300||b.day<today||b.mode==="walkin"&&b.day!==today||b.mode==="appointment"&&(typeof b.time!=="string"||!/^([01]\d|2[0-3]):[0-5]\d$/.test(b.time)))return fail("Renseignez le visiteur, le motif et un créneau valide.");
 const host=await a.client.from("membres").select("id,nom").eq("id",b.hostId).eq("statut","actif").maybeSingle();if(host.error||!host.data)return fail("Collaborateur à rencontrer indisponible.");
 const now=new Date().toISOString();
 const result=await a.client.from("administrative_visits").insert({visit_day:b.day,visitor_name:name,organization,purpose,host_member_id:host.data.id,host_name:host.data.nom,appointment_time:b.mode==="appointment"?b.time:null,status:b.mode==="appointment"?"planned":"present",created_by:a.userId,...(b.mode==="walkin"?{arrived_at:now,arrived_by:a.userId}:{})}).select(cols).single();
 if(result.error)return fail("Enregistrement de la visite impossible.",503);
 return NextResponse.json({visit:result.data},{status:201,headers});
}
export async function PATCH(request:Request){
 const a=await allowed(request,true);if("response" in a)return a.response;
 const b=await request.json().catch(()=>null);
 if(!b||typeof b.id!=="string"||!uuid.test(b.id)||!["arrive","depart","cancel"].includes(b.action))return fail("Action invalide.");
 const action=b.action,now=new Date().toISOString();
 const fields=action==="arrive"?{status:"present",arrived_at:now,arrived_by:a.userId}:action==="depart"?{status:"departed",departed_at:now,departed_by:a.userId}:{status:"cancelled",cancelled_at:now,cancelled_by:a.userId};
 let q=a.client.from("administrative_visits").update(fields).eq("id",b.id).eq("status",action==="depart"?"present":"planned");
 if(action==="arrive")q=q.eq("visit_day",workDay());
 const r=await q.select(cols).maybeSingle();
 if(r.error)return fail("Actualisation impossible.",503);
 if(!r.data)return fail("Visite déjà modifiée ou date différente.",409);
 return NextResponse.json({visit:r.data},{headers});
}
