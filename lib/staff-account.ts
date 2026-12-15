import type {AdminContext} from "@/lib/admin-api";
export async function responsibleMemberFor(a:AdminContext):Promise<string|null>{
 const l=await a.client.from("staff_account_links").select("member_id").eq("account_id",a.userId).maybeSingle();
 if(l.error)throw Error("Impossible de vérifier la liaison du personnel.");
 if(!l.data)return null;
 const m=await a.client.from("membres").select("id,role,fonctions_metier,statut").eq("id",l.data.member_id).maybeSingle();
 if(m.error)throw Error("Impossible de vérifier la fiche du personnel.");
 if(!m.data||m.data.statut!=="actif"||![m.data.role,...(m.data.fonctions_metier??[])].some(r=>r==="journaliste"||r==="correspondant"))return null;
 return m.data.id;
}
export function ownsSubject(row:{responsible_member_id?:string|null;jri_id:string|null},account:string,member:string|null){
 return row.responsible_member_id ? row.responsible_member_id===member : row.jri_id===account;
}
export function assignmentFilter(account:string,member:string|null){
 return member?`responsible_member_id.eq.${member},and(responsible_member_id.is.null,jri_id.eq.${account})`:`and(responsible_member_id.is.null,jri_id.eq.${account})`;
}
