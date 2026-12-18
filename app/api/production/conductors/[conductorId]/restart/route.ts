import {NextResponse} from "next/server";
import {authorizeProduction,type AdminContext,type Authorization} from "@/lib/admin-api";
import {canControlLive} from "@/lib/production";
import {hasBusinessRole} from "@/lib/types";
import {withActionFeedback} from "@/lib/server-action-feedback";
export const dynamic="force-dynamic";
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const response=(data:object,status=200)=>NextResponse.json(data,{status,headers:{"Cache-Control":"private,no-store"}});
const fail=(error:string,status=400)=>response({error},status);
const mayReopen=(a:AdminContext)=>a.appRole==="admin"||hasBusinessRole(a.roleMetiers,"directeur_information")||hasBusinessRole(a.roleMetiers,"redacteur_en_chef")||hasBusinessRole(a.roleMetiers,"chef_edition");
async function authorize(request:Request,id:string):Promise<Authorization>{
 const a=await authorizeProduction(request,"timeline",["presenter"]);
 if("response" in a)return a; if(!canControlLive(a.appRole,a.roleMetiers))return {response:fail("Relance réservée aux responsables habilités.",403)};
 if(!uuid.test(id))return {response:fail("Conducteur introuvable.",404)};
 return a;
}
export async function GET(request:Request,{params}:{params:{conductorId:string}}){
 const id=params.conductorId,a=await authorize(request,id);if("response" in a)return a.response;
 const [edition,event]=await Promise.all([
  a.client.from("production_conductors").select("id,name,workflow_state").eq("id",id).is("archived_at",null).maybeSingle(),
  a.client.from("production_live_events").select("id").eq("conductor_id",id).order("occurred_at",{ascending:false}).order("id",{ascending:false}).limit(1).maybeSingle()
 ]);
 if(edition.error||event.error)return fail("Impossible de vérifier l’état du direct.",503);
 if(!edition.data||edition.data.workflow_state==="archive")return fail("Conducteur introuvable ou archivé.",404);
 if(edition.data.workflow_state==="clos"&&!mayReopen(a))return fail("La réouverture d’une édition clôturée est réservée à la direction éditoriale.",403);
 return response({name:edition.data.name,eventId:event.data?.id??null});
}
async function restart(request:Request,{params}:{params:{conductorId:string}}){
 const id=params.conductorId,a=await authorize(request,id);if("response" in a)return a.response;
 const b=await request.json().catch(()=>null);
 if(!b||b.confirm!==true||!(b.eventId===null||typeof b.eventId==="string"&&uuid.test(b.eventId)))return fail("Confirmation de relance invalide.");
 const stop=b.action==="stop";
 const r=await a.client.rpc(stop?"stop_saved_tv_edition":"restart_saved_tv_edition",{p_edition:id,p_actor:a.userId,p_expected_event:b.eventId,p_allow_closed:mayReopen(a)});
 if(r.error)return fail(r.error.code==="23514"?r.error.message:"Action non confirmée. Vérifiez l’état du direct.",r.error.code==="23514"?409:503);
 if(!r.data||(stop?r.data.stopped!==true:typeof r.data.subjectId!=="string"))return fail("Action non confirmée.",502);
 return response(r.data);
}
export const POST=withActionFeedback(restart,(_,r)=>r.stopped?"Direct arrêté · chronomètres à zéro":"Conducteur relancé depuis le début");
