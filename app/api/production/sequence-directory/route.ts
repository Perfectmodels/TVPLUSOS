import {NextResponse} from "next/server";
import {authorizeProduction} from "@/lib/admin-api";
export const dynamic="force-dynamic";
export async function GET(request:Request){
 const a=await authorizeProduction(request,"writing");if("response" in a)return a.response;
 const [m,s]=await Promise.all([
  a.client.from("membres").select("id,nom,matricule,role,fonctions_metier").eq("statut","actif").order("nom").limit(1000),
  a.client.from("tv_speakers").select("id,name,occupation").order("name").limit(1000)
 ]);
 if(m.error||s.error)return NextResponse.json({error:"Répertoires indisponibles."},{status:503});
 return NextResponse.json({journalists:(m.data??[]).filter(x=>[x.role,...(x.fonctions_metier??[])].some(r=>r==="journaliste"||r==="correspondant")),speakers:s.data??[]},{headers:{"Cache-Control":"private,no-store"}});
}
