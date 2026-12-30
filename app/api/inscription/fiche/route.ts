import {NextResponse} from "next/server";
import {createClient} from "@supabase/supabase-js";
import {authorizeUser} from "@/lib/admin-api";
import {isRoleKey} from "@/lib/types";
import {validateDossier} from "@/lib/staff-dossier";
const headers={"Cache-Control":"private,no-store"};
const fail=(error:string,status=400)=>NextResponse.json({error},{status,headers});
export const dynamic="force-dynamic";
export async function GET(request:Request){
 const a=await authorizeUser(request);if("response" in a)return a.response;
 const [profile,link,user]=await Promise.all([a.client.from("profiles").select("nom,role_metier,role_metiers").eq("id",a.userId).single(),a.client.from("staff_account_links").select("member_id").eq("account_id",a.userId).maybeSingle(),a.client.auth.admin.getUserById(a.userId)]);
 if(profile.error||link.error||user.error)return fail("Fiche indisponible.",503);
 const id=link.data?.member_id;
 const member=id?await a.client.from("membres").select("nom,email,telephone,pole,matricule,role,fonctions_metier").eq("id",id).single():null;
 const approved=id?await a.client.from("staff_registration_requests").select("details").eq("member_id",id).eq("status","approved").eq("declaration_version",2).order("reviewed_at",{ascending:false}).limit(1).maybeSingle():null;
 const pending=await a.client.from("staff_registration_requests").select("details,phone,requested_role,status").eq("account_id",a.userId).eq("status","pending").eq("declaration_version",2).maybeSingle();
 if(member?.error||approved?.error||pending.error)return fail("Fiche indisponible.",503);
 return NextResponse.json({name:profile.data.nom,email:user.data.user?.email,member:member?.data??null,role:profile.data.role_metier,roles:profile.data.role_metiers,details:pending.data?.details??approved?.data?.details??{},phone:pending.data?.phone??member?.data?.telephone??"",pending:!!pending.data,requestedRole:pending.data?.requested_role??profile.data.role_metier},{headers});
}
export async function POST(request:Request){
 if(Number(request.headers.get("content-length")||0)>370000)return fail("Document trop volumineux.",413);
 const raw=await request.text();if(raw.length>370000)return fail("Document trop volumineux.",413);
 let b;try{b=JSON.parse(raw)}catch{return fail("Demande invalide.")}
 if(!b||typeof b!=="object"||Array.isArray(b))return fail("Demande invalide.");
 if(b.website)return NextResponse.json({received:true},{status:202,headers});
 const details=validateDossier(b.details);
 if(!details||!isRoleKey(b.role)||typeof b.phone!=="string"||b.phone.trim().length<6||b.phone.length>40||b.consent!==true)return fail("Vérifiez les champs obligatoires et la photo.");
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;if(!url||!key)return fail("Service indisponible.",503);
 const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 let email=typeof b.email==="string"?b.email.trim().toLowerCase():"",account:null|string=null;
 if(request.headers.has("authorization")){
  const a=await authorizeUser(request);if("response" in a)return a.response;
  const user=await a.client.auth.admin.getUserById(a.userId);if(user.error||!user.data.user?.email||!user.data.user.email_confirmed_at)return fail("Adresse du compte non vérifiée.",403);
  email=user.data.user.email.toLowerCase();account=a.userId;
 }
 if(!email||email.length>320||!/^\S+@[^\s@]+\.[^\s@]+$/.test(email)||email.split("@").length!==2)return fail("Adresse e-mail invalide.");
 const name=(details.firstName+" "+details.lastName).trim();if(name.length>120)return fail("Nom trop long.");
 const r=await db.rpc("submit_staff_dossier",{p_name:name,p_email:email,p_phone:b.phone,p_role:b.role,p_details:details,p_account:account});
 if(r.error)return fail("Demande non confirmée. Réessayez ultérieurement.",503);
 if(r.data==="rate")return fail("Trop de demandes simultanées. Réessayez plus tard.",429);
 return NextResponse.json({received:true},{status:202,headers});
}
