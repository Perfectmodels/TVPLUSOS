import {NextResponse} from "next/server";
import {authorizeWorkspace} from "@/lib/admin-api";
export const dynamic="force-dynamic";
export async function GET(request:Request){
 const a=await authorizeWorkspace(request,"pole_innovation_tech");if("response" in a)return a.response;
 if(a.appRole!=="admin"&&a.deniedModules.includes("tasks"))return NextResponse.json({error:"Accès restreint."},{status:403});
 // Minimal health signals only: no environment secrets, logs, private personnel, or storage bucket names.
 const [db,storage,watch,incidents]=await Promise.all([
  a.client.from("production_conductors").select("id",{head:true,count:"exact"}).limit(1),
  a.client.storage.listBuckets(),
  a.client.from("editorial_watch_items").select("detected_at").order("detected_at",{ascending:false}).limit(1),
  a.client.from("workspace_items").select("id",{head:true,count:"exact"}).eq("role_key","pole_innovation_tech").eq("type","incident").neq("status","termine").is("archived_at",null)
 ]);
 return NextResponse.json({checkedAt:new Date().toISOString(),services:[
  {label:"Base TV+ AOS",state:db.error?"attention":"accessible",detail:db.error?"Contrôle de lecture échoué":"Lecture de contrôle réussie"},
  {label:"Stockage multimédia",state:storage.error?"attention":"accessible",detail:storage.error?"Inventaire indisponible":"Inventaire accessible, transferts non testés"},
  {label:"Collecte de veille",state:watch.error?"attention":"non_verifie",detail:watch.error?"Lecture indisponible":watch.data?.[0]?.detected_at?"Dernier élément reçu : "+new Date(watch.data[0].detected_at).toLocaleString("fr-FR",{timeZone:"Africa/Libreville"}):"Aucun élément détecté"},
  {label:"Signal antenne et déploiements externes",state:"non_verifie",detail:"Aucune mesure directe des encodeurs ou liaison déploiement configurée dans ce poste"}
 ],incidents:incidents.error?null:incidents.count},{headers:{"Cache-Control":"private,no-store"}});
}
