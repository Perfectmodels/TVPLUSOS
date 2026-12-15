import {NextResponse} from "next/server";
import {authorizeProduction} from "@/lib/admin-api";
import {canManageGuests} from "@/lib/production";
const fail=(error:string,status=400)=>NextResponse.json({error},{status,headers:{"Cache-Control":"private,no-store"}});
export async function POST(request:Request,{params}:{params:{guestId:string}}){
 const a=await authorizeProduction(request,"guests");if("response" in a)return a.response;
 if(!canManageGuests(a.appRole,a.roleMetiers))return fail("Accès réservé à la gestion des invitations.",403);
 if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(params.guestId))return fail("Invité introuvable.",404);
 const r=await a.client.rpc("create_guest_confirmation_link",{p_guest:params.guestId,p_actor:a.userId});
 if(r.error||!r.data||typeof r.data.token!=="string")return fail(r.error?.code==="23514"?r.error.message:"Lien indisponible.",409);
 return NextResponse.json({path:"/invitation/"+r.data.token,expiresAt:r.data.expires_at,response:r.data.response},{headers:{"Cache-Control":"private,no-store"}});
}