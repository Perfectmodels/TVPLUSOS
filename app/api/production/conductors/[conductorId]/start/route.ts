import {NextResponse} from "next/server";
import {authorizeProduction} from "@/lib/admin-api";
import {canControlLive} from "@/lib/production";
import {withActionFeedback} from "@/lib/server-action-feedback";
const fail=(error:string,status=400)=>NextResponse.json({error},{status,headers:{"Cache-Control":"private,no-store"}});
async function start(request:Request,{params}:{params:{conductorId:string}}){
 const a=await authorizeProduction(request,"timeline",["presenter"]);if("response" in a)return a.response;
 if(!canControlLive(a.appRole,a.roleMetiers))return fail("Le lancement est réservé aux responsables habilités.",403);
 if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(params.conductorId))return fail("Conducteur introuvable.",404);
 const r=await a.client.rpc("start_saved_tv_edition",{p_edition:params.conductorId,p_actor:a.userId});
 if(r.error)return fail(r.error.code==="23514"?r.error.message:"Lancement non confirmé. Vérifiez l’état du direct.",r.error.code==="23514"?409:503);
 if(!r.data||typeof r.data.subjectId!=="string"||typeof r.data.alreadyLive!=="boolean")return fail("Lancement non confirmé.",502);
 return NextResponse.json(r.data,{headers:{"Cache-Control":"private,no-store"}});
}
export const POST=withActionFeedback(start,(_b,r)=>r.alreadyLive?{kind:"info",title:"Émission déjà en cours"}:"Émission lancée");
