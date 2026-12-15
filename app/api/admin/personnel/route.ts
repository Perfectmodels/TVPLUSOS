import {NextResponse} from "next/server";
import {authorizeUser,type Authorization} from "@/lib/admin-api";
import {isRoleKey,normalizeRoleMetiers} from "@/lib/types";
export const dynamic="force-dynamic";
const fields="id,nom,email,telephone,role,statut,created_at,matricule,matricule_source,pole,specialites,fonction_source,fonctions_metier,sujets_historiques,photo_url";
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function isSavedMember(value:unknown):value is {id:string;nom:string;role:import("@/lib/types").RoleKey}{
 if(typeof value!=="object"||value===null)return false;
 const row=value as Record<string,unknown>;
 return typeof row.id==="string"&&UUID.test(row.id)&&typeof row.nom==="string"&&isRoleKey(row.role);
}
function fail(error:string,status=400){return NextResponse.json({error},{status})}
async function authorize(request:Request):Promise<Authorization>{const a=await authorizeUser(request);if("response" in a)return a;if(a.appRole!=="admin"&&a.appRole!=="rh")return {response:fail("Accès réservé à la gestion du personnel.",403)};return a}
export async function GET(request:Request){
 const a=await authorize(request);if("response" in a)return a.response;
 const {data,error,count}=await a.client.from("membres").select(fields,{count:"exact"}).order("nom").limit(1000);
 if(error)return fail(error.message,500);
 const pending=await a.client.from("journalist_import_registry").select("source_key,fiche").is("member_id",null).limit(200);
 if(pending.error)return fail(pending.error.message,500);
 const linked=a.appRole==="admin"?await a.client.from("staff_account_links").select("member_id,account_id").limit(1000):{data:[],error:null};
 if(linked.error)return fail("Liaisons indisponibles.",503);
 const links=new Map((linked.data??[]).map(x=>[x.member_id,x.account_id]));
 return NextResponse.json({members:(data??[]).map(p=>({...p,account_id:links.get(p.id)??null})),total:count??data?.length??0,pending:pending.data??[]},{headers:{"Cache-Control":"private,no-store"}});
}
async function write(request:Request,create:boolean){
 const a=await authorize(request);if("response" in a)return a.response;
 const b=await request.json().catch(()=>null);
 if(!b||typeof b!=="object"||Array.isArray(b)||Object.keys(b).some(k=>!["sourceKey","id","nom","email","telephone","role","statut","matricule_source","pole","specialites","fonction_source","fonctions_metier"].includes(k)))return fail("Fiche invalide.");
 if(!create&&(typeof b.id!=="string"||!UUID.test(b.id)))return fail("Membre introuvable.",404);
 if(typeof b.nom!=="string"||!b.nom.trim()||b.nom.trim().length>120||!isRoleKey(b.role)||!["actif","conge","inactif"].includes(b.statut))return fail("Nom, fonction et statut sont obligatoires.");
 const email=typeof b.email==="string"?b.email.trim().toLowerCase():"";
 if(email&&(email.length>320||!/^\S+@[^\s@]+\.[^\s@]+$/.test(email)||email.split("@").length!==2))return fail("Adresse e-mail invalide.");
 if(!Array.isArray(b.fonctions_metier)||b.fonctions_metier.length>15||!b.fonctions_metier.every(isRoleKey))return fail("Fonctions métier invalides.");
 for(const [key,max] of [["telephone",40],["matricule_source",120],["pole",150],["specialites",2000],["fonction_source",150]] as const){if(typeof b[key]!=="string"||b[key].length>max)return fail("Champ invalide : "+key);}
 const changes={nom:b.nom.trim(),email:email||null,telephone:b.telephone.trim(),role:b.role,statut:b.statut,matricule_source:b.matricule_source.trim()||null,pole:b.pole.trim(),specialites:b.specialites.trim(),fonction_source:b.fonction_source.trim(),fonctions_metier:normalizeRoleMetiers(b.fonctions_metier,b.role)};
 if(b.sourceKey!==undefined&&(!create||typeof b.sourceKey!=="string"||!b.sourceKey||b.sourceKey.length>200))return fail("Référence d’import invalide.");
 const result=create&&b.sourceKey?await a.client.rpc("complete_personnel_import",{p_source_key:b.sourceKey,p_fiche:changes}).single():create?await a.client.from("membres").insert(changes).select(fields).single():await a.client.from("membres").update(changes).eq("id",b.id).select(fields).maybeSingle();
 if(result.error)return fail(result.error.code==="23505"?"Adresse e-mail déjà utilisée.":result.error.message,result.error.code==="23505"?409:500);
 const member:unknown=result.data;
 if(!member)return fail("Membre introuvable.",404);
 if(!isSavedMember(member))return fail("Le serveur n’a pas retourné une fiche valide. Actualisez l’annuaire avant de réessayer.",502);
 const log=await a.client.from("activity_log").insert({actor_id:a.userId,role_key:member.role,entity_id:member.id,action:create?"create":"update",summary:(create?"Création de la fiche ":"Modification de la fiche ")+member.nom});
 return NextResponse.json({member,auditWarning:!!log.error},{status:create?201:200});
}
export async function POST(request:Request){return write(request,true)}
export async function PATCH(request:Request){return write(request,false)}
