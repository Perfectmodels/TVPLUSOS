import "server-only";
export function internationalSmsNumber(input:string){
 const raw=input.trim().replace(/[\s().-]/g,"");
 const number=raw.startsWith("+")?raw.slice(1):raw.startsWith("00")?raw.slice(2):/^241\d{8}$/.test(raw)?raw:"";
 return /^[1-9]\d{7,14}$/.test(number)?number:null;
}
export function smsConfig(){
 const apiKey=process.env.TEXTBEE_API_KEY?.trim();
 return apiKey?{apiKey}:null;
}
export async function sendInvitationSms(config:NonNullable<ReturnType<typeof smsConfig>>,number:string,message:string):Promise<{status:"accepted";uuid:string}|{status:"rejected"|"unknown"}>{
 try{
   const response=await fetch("https://api.textbee.dev/api/v1/gateway/send-sms",{
    method:"POST",cache:"no-store",redirect:"error",signal:AbortSignal.timeout(15000),
    headers:{"x-api-key":config.apiKey,"Content-Type":"application/json"},
    body:JSON.stringify({recipients:["+"+number],message})
   });
   if(!response.ok)return {status:[400,401,403,404,422,429].includes(response.status)?"rejected":"unknown"};
   const result=await response.json();
   const batch=result?.data?.smsBatchId;
   if(result?.data?.success===true && typeof batch==="string" && /^[a-zA-Z0-9_-]{1,128}$/.test(batch)){
    return {status:"accepted",uuid:"textbee:"+batch};
   }
   return {status:"unknown"};
 }catch{return {status:"unknown"}}
}
