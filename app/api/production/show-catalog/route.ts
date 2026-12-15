import {NextResponse} from "next/server";
import {authorizeUser,authorizeAdmin} from "@/lib/admin-api";
import {readCatalog,toShow,type CatalogRow} from "@/lib/show-catalog-server";
import {normalizeShow} from "@/lib/show-catalog";
const headers={"Cache-Control":"private,no-store"};
const fail=(error:string,status=400)=>NextResponse.json({error},{status,headers});
export const dynamic="force-dynamic";
export async function GET(request:Request){
 const a=await authorizeUser(request);if("response" in a)return a.response;
 if(a.appRole==="en_attente")return fail("Compte en attente de validation.",403);
 try{return NextResponse.json({shows:await readCatalog(a.client),canManage:a.appRole==="admin"},{headers})}catch{return fail("Catalogue indisponible.",503)}
}
export async function POST(request:Request){
 const a=await authorizeAdmin(request);if("response" in a)return a.response;
 const b=await request.json().catch(()=>null);
 if(!b||typeof b.name!=="string"||!normalizeShow(b.name)||b.name.trim().length>70||b.name.includes(" · ")||typeof b.description!=="string"||b.description.length>180||!Array.isArray(b.aliases)||b.aliases.length>40||!b.aliases.every((x:unknown)=>typeof x==="string"&&x.trim().length>0&&x.length<=120&&!!normalizeShow(x))||typeof b.archived!=="boolean"||!(b.start===null||typeof b.start==="string"&&/^([01]\d|2[0-3]):[0-5]\d$/.test(b.start))||!(b.minutes===null||Number.isInteger(b.minutes)&&b.minutes>=1&&b.minutes<=1440)||![null,"week","sunday"].includes(b.schedule)||b.schedule&&(!b.start||!b.minutes))return fail("Vérifiez le nom, les alias et le créneau.");
 const existing=typeof b.id==="string"&&b.id.length>0;
 const id=existing?b.id:"em-"+crypto.randomUUID();
 if(!/^[a-z0-9][a-z0-9-]{0,62}$/.test(id)||id==="custom"||existing&&(typeof b.version!=="string"||!Number.isFinite(Date.parse(b.version))))return fail("Version ou identifiant invalide.");
 const r=await a.client.rpc("save_tv_show",{p_id:id,p_name:b.name,p_description:b.description,p_aliases:b.aliases,p_start:b.start,p_minutes:b.minutes,p_schedule:b.schedule,p_archived:b.archived,p_actor:a.userId,p_version:existing?b.version:null});
 if(r.error||!r.data)return fail(r.error?.code==="23505"||r.error?.code==="23514"?r.error.message:"Enregistrement impossible.",409);
 return NextResponse.json({show:toShow(r.data as CatalogRow)},{status:existing?200:201,headers});
}