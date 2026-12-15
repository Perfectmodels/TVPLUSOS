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
 a.client.from("production_conductors").select("id,name,air_date").is("archived_at",null).order("air_date",{ascending:false}).limit(1000),
 a.client.from("production_guests").select("speaker_id,conductor_id,air_date,show_name,stage").is("archived_at",null).order("air_date",{ascending:false}).limit(1000)
 ]);
 if(past.error||editions.error||live.error)return fail();
 return NextResponse.json({people:directory.data,history:past.data,editions:editions.data,live:live.data},{headers:{"Cache-Control":"private,no-store"}});
}