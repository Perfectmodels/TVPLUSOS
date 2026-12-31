import {NextResponse} from "next/server";
import {authorizeProduction} from "@/lib/admin-api";
import {canManageGuests} from "@/lib/production";
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const headers={"Cache-Control":"private,no-store"};
const publicSummary="id,name,occupation,organization,expertise,has_portrait";
const privateSummary="id,name,occupation,organization,expertise,has_portrait,phone,email";
const publicDetail="id,name,occupation,organization,expertise,has_portrait,biography,portrait_webp";
const privateDetail="id,name,occupation,organization,expertise,has_portrait,biography,phone,email,city,portrait_webp,profile_version";
const limits={organization:180,expertise:300,biography:3000,city:120} as const;
function validPortrait(v:unknown):v is string{
 if(v==="")return true;
 if(typeof v!=="string"||v.length>102400||!/^data:image\/webp;base64,[A-Za-z0-9+/]+={0,2}$/.test(v))return false;
 const b=Buffer.from(v.slice("data:image/webp;base64,".length),"base64");
 return b.length>=20&&b.toString("ascii",0,4)==="RIFF"&&b.readUInt32LE(4)+8===b.length&&b.toString("ascii",8,12)==="WEBP";
}
export async function GET(request:Request){
 const params=new URL(request.url).searchParams;
 const names=params.get("names")==="1";
 const a=await authorizeProduction(request,names?["writing","timeline","guests"]:"guests");
 if("response" in a)return a.response;
 const manage=!names&&canManageGuests(a.appRole,a.roleMetiers);
 const profile=params.get("profile"),portraits=params.get("portraits");
 // The names-only selector never returns contact data or images.
 if(!names&&profile){
  if(!uuid.test(profile))return NextResponse.json({error:"Profil invalide."},{status:400,headers});
  const table=a.client.from("tv_speakers");
  const result=await (manage?table.select(privateDetail):table.select(publicDetail)).eq("id",profile).maybeSingle();
  if(result.error)return NextResponse.json({error:"Fiche indisponible."},{status:503,headers});
  if(!result.data)return NextResponse.json({error:"Fiche introuvable."},{status:404,headers});
  const [visits,bookings]=await Promise.all([
   a.client.from("tv_speaker_visits").select("legacy_id,conductor_id,legacy_sequence,production_conductors(name,air_date)",{count:"exact"}).eq("speaker_id",profile).order("legacy_id").limit(100),
   a.client.from("production_guests").select("id,conductor_id,air_date,show_name,stage",{count:"exact"}).eq("speaker_id",profile).is("archived_at",null).order("air_date",{ascending:false}).limit(100)
  ]);
  if(visits.error||bookings.error)return NextResponse.json({error:"Historique de la fiche indisponible."},{status:503,headers});
  const bookingIds=(bookings.data??[]).map(booking=>booking.id);
  const links=bookingIds.length?await a.client.from("production_guest_invitation_links").select("guest_id,response").in("guest_id",bookingIds):{data:[],error:null};
  if(links.error)return NextResponse.json({error:"Suivi des confirmations indisponible."},{status:503,headers});
  const responses=new Map((links.data??[]).map(link=>[link.guest_id,link.response]));
  return NextResponse.json({person:result.data,canManage:manage,visits:visits.data,bookings:(bookings.data??[]).map(booking=>({...booking,invitation_response:responses.get(booking.id)??null})),visitCount:visits.count,bookingCount:bookings.count},{headers});
 }
 if(!names&&portraits){
  const ids=[...new Set(portraits.split(","))];
  if(ids.length>12||ids.some(id=>!uuid.test(id)))return NextResponse.json({error:"Sélection de portraits invalide."},{status:400,headers});
  const result=await a.client.from("tv_speakers").select("id,portrait_webp").in("id",ids).eq("has_portrait",true);
  if(result.error)return NextResponse.json({error:"Portraits indisponibles."},{status:503,headers});
  return NextResponse.json({portraits:result.data},{headers});
 }
 const table=a.client.from("tv_speakers");
 const directory=await (names?table.select("id,name,occupation"):manage?table.select(privateSummary):table.select(publicSummary)).order("name").limit(1000);
 const fail=()=>NextResponse.json({error:"Répertoire des intervenants indisponible."},{status:500});
 if(directory.error)return fail();
 if(names)return NextResponse.json({people:directory.data},{headers});
 if(params.get("directory")==="1"){
  const editions=await a.client.from("production_conductors").select("id,name,air_date,planned_start,planned_duration_seconds,edition_theme,presenter_name").is("archived_at",null).order("air_date",{ascending:false}).limit(1000);
  if(editions.error)return fail();
  return NextResponse.json({canManage:manage,people:directory.data,editions:editions.data},{headers});
 }
 const [past,editions,live]=await Promise.all([
 a.client.from("tv_speaker_visits").select("speaker_id,conductor_id,legacy_conductor,legacy_sequence,milestones").limit(1000),
 a.client.from("production_conductors").select("id,name,air_date,planned_start,planned_duration_seconds,edition_theme,presenter_name").is("archived_at",null).order("air_date",{ascending:false}).limit(1000),
 a.client.from("production_guests").select("speaker_id,conductor_id,air_date,show_name,stage").is("archived_at",null).order("air_date",{ascending:false}).limit(1000)
 ]);
 if(past.error||editions.error||live.error)return fail();
 return NextResponse.json({canManage:manage,people:directory.data,history:past.data,editions:editions.data,live:live.data},{headers:{"Cache-Control":"private,no-store"}});
}
async function saveProfile(request:Request,edit:boolean){
 const auth=await authorizeProduction(request,"guests");
 if("response" in auth)return auth.response;
 const fail=(error:string,status=400)=>NextResponse.json({error},{status});
 if(!canManageGuests(auth.appRole,auth.roleMetiers))return fail("Gestion des invités non autorisée.",403);
 const body=await request.json().catch(()=>null);
 const keys=["name","occupation","phone","email"] as const;
 if(!body||keys.some(k=>typeof body[k]!=="string"))return fail("Fiche incomplète.");
 const name=body.name.trim().replace(/\s+/g," "),occupation=body.occupation.trim(),phone=body.phone.trim(),email=body.email.trim();
 if(!name||name.length>120||occupation.length>160||phone.length>40||email.length>320||email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return fail("Vérifiez le nom, la fonction et les coordonnées.");
 if(edit&&(!body.previous||keys.some(k=>typeof body.previous[k]!=="string")||typeof body.id!=="string"||!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(body.id)))return fail("Fiche à modifier invalide.");
 const fields:Record<string,string>={name,occupation,phone,email,profile_version:crypto.randomUUID()};
 const extra=body.details;
 if(extra!==undefined){
  if(!extra||typeof extra!=="object"||Object.keys(limits).some(k=>typeof extra[k]!=="string"||extra[k].trim().length>limits[k as keyof typeof limits])||!validPortrait(extra.portrait_webp))return fail("Vérifiez les informations et le portrait WebP (75 Ko maximum).");
  if(edit&&(typeof body.previous.profile_version!=="string"||!uuid.test(body.previous.profile_version)))return fail("Rechargez la fiche avant de la modifier.",409);
  for(const k of Object.keys(limits))fields[k]=extra[k].trim();
  fields.portrait_webp=extra.portrait_webp;
 }
 const table=()=>auth.client.from("tv_speakers");
 const similar=await table().select("id,name,occupation,phone,email").ilike("name",name.replace(/[\\%_]/g,"\\$&"));
 if(similar.error)return fail("Vérification du répertoire impossible.",503);
 if(similar.data?.some(p=>(!edit||p.id!==body.id)&&p.occupation.trim().toLowerCase()===occupation.toLowerCase()&&p.phone.replace(/\s/g,"")===phone.replace(/\s/g,"")&&p.email.trim().toLowerCase()===email.toLowerCase()))return fail("Ce profil existe déjà dans le répertoire.",409);
 let write=edit?table().update(fields).eq("id",body.id).eq("name",body.previous.name).eq("phone",body.previous.phone).eq("occupation",body.previous.occupation).eq("email",body.previous.email):table().insert(fields);
 if(edit&&extra!==undefined)write=write.eq("profile_version",body.previous.profile_version);
 const result=await write.select(privateSummary).maybeSingle();
 if(result.error)return fail("Enregistrement du profil impossible.",500);
 if(!result.data)return fail("La fiche a changé. Rechargez le répertoire avant de la modifier.",409);
 return NextResponse.json({person:result.data},{status:edit?200:201,headers:{"Cache-Control":"private,no-store"}});
}
export function POST(request:Request){return saveProfile(request,false)}
export function PATCH(request:Request){return saveProfile(request,true)}

