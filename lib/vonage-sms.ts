import "server-only";
export function internationalSmsNumber(input:string){
 const raw=input.trim().replace(/[\s().-]/g,"");
 const number=raw.startsWith("+")?raw.slice(1):raw.startsWith("00")?raw.slice(2):/^241\d{8}$/.test(raw)?raw:"";
 return /^[1-9]\d{7,14}$/.test(number)?number:null;
}
export function smsConfig(){
 const apiKey=process.env.TEXTBEE_API_KEY?.trim();
 if(apiKey)return {provider:"textbee" as const,apiKey};
 if(process.env.TEXTBEE_API_KEY!==undefined)return null;
 const key=process.env.VONAGE_API_KEY?.trim(),secret=process.env.VONAGE_API_SECRET?.trim(),sender=process.env.VONAGE_SMS_SENDER?.trim();
 return key&&secret&&sender?{provider:"vonage" as const,key,secret,sender}:null;
}
export async function sendInvitationSms(config:NonNullable<ReturnType<typeof smsConfig>>,number:string,message:string):Promise<{status:"accepted";uuid:string}|{status:"rejected"|"unknown"}>{
 try{
  if(config.provider==="textbee"){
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
  }
  const response=await fetch("https://api.nexmo.com/v1/messages",{method:"POST",cache:"no-store",signal:AbortSignal.timeout(15000),headers:{Authorization:"Basic "+Buffer.from(config.key+":"+config.secret).toString("base64"),"Content-Type":"application/json",Accept:"application/json"},body:JSON.stringify({channel:"sms",message_type:"text",to:number,from:config.sender,text:message})});
  if(!response.ok)return {status:[400,401,403,404,422,429].includes(response.status)?"rejected":"unknown"};
  const data:unknown=await response.json();
  if(data&&typeof data==="object"&&"message_uuid" in data&&typeof data.message_uuid==="string"&&/^[a-f0-9-]{36}$/i.test(data.message_uuid))return {status:"accepted",uuid:data.message_uuid};
  return {status:"unknown"};
 }catch{return {status:"unknown"}}
}
