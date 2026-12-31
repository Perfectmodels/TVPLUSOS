import type {AdminContext} from "@/lib/admin-api";
export async function receptionAccess(a:AdminContext){
 if(a.appRole==="admin")return {read:true,write:true};
 const [grant,link]=await Promise.all([
  a.client.from("attendance_reception").select("enabled").eq("account_id",a.userId).maybeSingle(),
  a.client.from("staff_account_links").select("member_id").eq("account_id",a.userId).maybeSingle()
 ]);
 if(grant.error||link.error)throw Error("Habilitation accueil indisponible.");
 let write=false;
 if(grant.data?.enabled&&link.data?.member_id){
  const member=await a.client.from("membres").select("statut").eq("id",link.data.member_id).maybeSingle();
  if(member.error)throw Error("Dossier accueil indisponible.");
  write=member.data?.statut==="actif";
 }
 return {read:write||a.roleMetiers.includes("president_directeur_general"),write};
}
