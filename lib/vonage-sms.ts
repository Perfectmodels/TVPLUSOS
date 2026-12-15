import "server-only";
export function internationalSmsNumber(input:string){
 const raw=input.trim().replace(/[\s().-]/g,"");
 const number=raw.startsWith("+")?raw.slice(1):raw.startsWith("00")?raw.slice(2):/^241\d{8}$/.test(raw)?raw:"";
 return /^[1-9]\d{7,14}$/.test(number)?number:null;
}
export function vonageConfig(){
 const key=process.env.VONAGE_API_KEY?.trim(),secret=process.env.VONAGE_API_SECRET?.trim(),sender=process.env.VONAGE_SMS_SENDER?.trim();
 return key&&secret&&sender?{key,secret,sender}:null;
}
export async function sendInvitationSms(config:NonNullable<ReturnType<typeof vonageConfig>>,number:string,message:string):Promise<{status:"accepted";uuid:string}|{status:"rejected"|"unknown"}>{
 try{
  const response=await fetch("https://api.nexmo.com/v1/messages",{method:"POST",cache:"no-store",signal:AbortSignal.timeout(15000),headers:{Authorization:"Basic "+Buffer.from(config.key+":"+config.secret).toString("base64"),"Content-Type":"application/json",Accept:"application/json"},body:JSON.stringify({channel:"sms",message_type:"text",to:number,from:config.sender,text:message})});
  if(!response.ok)return {status:[400,401,403,404,422,429].includes(response.status)?"rejected":"unknown"};
  const data:unknown=await response.json();
  if(data&&typeof data==="object"&&"message_uuid" in data&&typeof data.message_uuid==="string"&&/^[a-f0-9-]{36}$/i.test(data.message_uuid))return {status:"accepted",uuid:data.message_uuid};
  return {status:"unknown"};
 }catch{return {status:"unknown"}}
}
