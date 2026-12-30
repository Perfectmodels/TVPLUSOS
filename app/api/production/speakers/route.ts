import {NextResponse} from "next/server";
import {authorizeProduction} from "@/lib/admin-api";
import {canManageGuests} from "@/lib/production";
export async function GET(request:Request){
 const names=new URL(request.url).searchParams.get("names")==="1";
 const a=await authorizeProduction(request,names?["writing","timeline","guests"]:"guests");
 if("response" in a)return a.response;
 const manage=!names&&canManageGuests(a.appRole,a.roleMetiers);
 const directory=await a.client.from("tv_speakers").select(manage?"id,name,occupation,email,phone":"id,name,occupation").order("name").limit(1000);
 const fail=()=>NextResponse.json({error:"Répertoire des intervenants indisponible."},{status:500});
 if(directory.error)return fail();
 if(names)return NextResponse.json({people:directory.data});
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
 const fields={name,occupation,phone,email};
 const table=()=>auth.client.from("tv_speakers");
 const similar=await table().select("id,name,occupation,phone,email").ilike("name",name.replace(/[\\%_]/g,"\\$&"));
 if(similar.error)return fail("Vérification du répertoire impossible.",503);
 if(similar.data?.some(p=>(!edit||p.id!==body.id)&&p.occupation.trim().toLowerCase()===occupation.toLowerCase()&&p.phone.replace(/\s/g,"")===phone.replace(/\s/g,"")&&p.email.trim().toLowerCase()===email.toLowerCase()))return fail("Ce profil existe déjà dans le répertoire.",409);
 const write=edit?table().update(fields).eq("id",body.id).eq("name",body.previous.name).eq("phone",body.previous.phone).eq("occupation",body.previous.occupation).eq("email",body.previous.email):table().insert(fields);
 const result=await write.select("id,name,occupation,phone,email").maybeSingle();
 if(result.error)return fail("Enregistrement du profil impossible.",500);
 if(!result.data)return fail("La fiche a changé. Rechargez le répertoire avant de la modifier.",409);
 return NextResponse.json({person:result.data},{status:edit?200:201,headers:{"Cache-Control":"private,no-store"}});
}
export function POST(request:Request){return saveProfile(request,false)}
export function PATCH(request:Request){return saveProfile(request,true)}
