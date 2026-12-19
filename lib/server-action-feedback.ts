import "server-only";
type Feedback={kind:"success"|"info"|"warning"|"error";title:string;description?:string};
type Json=Record<string,unknown>;
type Describe=(request:Json,response:Json)=>Feedback|string;
const record=(value:unknown):Json=>value!==null&&typeof value==="object"&&!Array.isArray(value)?value as Json:{};
export function withActionFeedback<Args extends unknown[]>(handler:(request:Request,...args:Args)=>Promise<Response>,describe:Describe){
 return async(request:Request,...args:Args)=>{
  // Clone only JSON action requests. The original request remains available to the handler.
  const input=request.headers.get("content-type")?.includes("application/json")?request.clone().json().then(record).catch(()=>({})):Promise.resolve({});
  const response=await handler(request,...args);
  let feedback:Feedback;
  if(response.ok){
   const payload=await response.clone().json().then(record).catch(()=>({}));
   const result=describe(await input,payload);
   feedback=typeof result==="string"?{kind:"success",title:result}:result;
  }else{
   const conflict=response.status===409?await response.clone().json().then(record).catch(()=>null):null;
   feedback=response.status===409&&typeof conflict?.error==="string"?
    {kind:"warning",title:"Action non appliquée",description:conflict.error.slice(0,300)}:
    response.status===409?{kind:"warning",title:"Action non appliquée",description:"L’état a changé ou cette opération n’est pas autorisée dans le statut actuel."}:
    response.status===401||response.status===403?{kind:"error",title:"Accès refusé",description:"Vérifiez votre session et vos autorisations."}:
    response.status>=500?{kind:"error",title:"Action non confirmée",description:"Vérifiez l’état enregistré avant de réessayer."}:
    {kind:"error",title:"Action refusée",description:"Consultez le détail dans le formulaire."};
  }
  // A receipt must never change the mutation result if metadata cannot be attached.
  try{response.headers.set("X-TVPlus-Action",encodeURIComponent(JSON.stringify(feedback)))}catch{/* Preserve the original response. */}
  return response;
 };
}
