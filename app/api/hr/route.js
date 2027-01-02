import {NextResponse} from 'next/server';
import {authorizeUser} from '@/lib/admin-api';
import {HrError,hrCall,hrFailure} from '@/lib/hr.mjs';
export const dynamic='force-dynamic';
const J=(data,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'private, no-store'}});
// Les droits sont décidés dans la base, par hr_can : la route n’en ajoute ni n’en retire.
async function call(a,name,args={}){
 const {data,error}=await a.client.rpc(name,{...args,p_actor:a.userId});
 if(error){const [status,message]=hrFailure(error);if(status===503)console.error('RH failure',name,error.code);throw new HrError(status,message)}
 return data;
}
const respond=async run=>{try{return J(await run())}catch(e){if(e instanceof HrError)return J({error:e.message},e.status);console.error('RH failure',e?.name);return J({error:'Service RH indisponible. Aucune modification confirmée.'},503)}};
export async function GET(req){
 const a=await authorizeUser(req);if('response' in a)return a.response;
 return respond(async()=>{
  const state=await call(a,'hr_staff');
  return state.role==='pdg'?{...state,salary_accounts:await call(a,'hr_salary_accounts')}:state;
 });
}
export async function POST(req){
 const a=await authorizeUser(req);if('response' in a)return a.response;
 return respond(async()=>{
  const raw=await req.text();if(raw.length>16384)throw new HrError(413,'Requête volumineuse.');
  let b;try{b=JSON.parse(raw)}catch{throw new HrError(400,'Requête invalide.')}
  const [name,args]=hrCall(b);return {ok:true,result:await call(a,name,args)};
 });
}
