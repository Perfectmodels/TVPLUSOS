import {withActionFeedback} from "@/lib/server-action-feedback";
import {NextResponse} from "next/server";
import {authorizeProduction} from "@/lib/admin-api";
import {canControlLive} from "@/lib/production";
export const dynamic="force-dynamic";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
async function handlePOST(request:Request){
 const auth=await authorizeProduction(request,"timeline",["presenter"]);
 if("response" in auth)return auth.response;
 if(!canControlLive(auth.appRole,auth.roleMetiers))return NextResponse.json({error:"Contrôle réservé à la réalisation et à la direction éditoriale."},{status:403});
 const b=await request.json().catch(()=>null);
 if(!b||typeof b.conductorId!=="string"||!uuid.test(b.conductorId)||typeof b.nextId!=="string"||!uuid.test(b.nextId)||(b.currentId!==null&&(typeof b.currentId!=="string"||!uuid.test(b.currentId))))return NextResponse.json({error:"Transition invalide."},{status:400});
 const {data,error}=await auth.client.rpc("take_production_sequence",{p_conductor:b.conductorId,p_current:b.currentId,p_next:b.nextId,p_actor:auth.userId});
 if(error)return NextResponse.json({error:error.message},{status:error.code==="23514"?409:500});
 return NextResponse.json({subject:data,serverNow:Date.now()});
}

export const POST=withActionFeedback(handlePOST,b=>b.currentId? "Top séquence suivante confirmé":"Conducteur lancé");
