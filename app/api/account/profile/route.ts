import {authorizeUser} from "@/lib/admin-api";
import {NextResponse} from "next/server";
import {workDay} from "@/lib/newsroom";

export async function GET(request:Request){
 const auth=await authorizeUser(request);
 if("response" in auth)return auth.response;
 const {client,userId}=auth;
 const [profile,link]=await Promise.all([
  client.from("profiles").select("nom,matricule").eq("id",userId).single(),
  client.from("staff_account_links").select("member_id").eq("account_id",userId).maybeSingle()
 ]);
 const id=link.data?.member_id;
 const entry=id?await client.from("pointages").select("arrivee,depart").eq("jour",workDay()).eq("membre_id",id).maybeSingle():null;
 if(profile.error||link.error||entry?.error)return NextResponse.json({error:"Fiche indisponible."},{status:503});
 return NextResponse.json({...profile.data,id, ...entry?.data},{headers:{"Cache-Control":"private,no-store"}});
}
