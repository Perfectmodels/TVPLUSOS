import {NextResponse} from "next/server";
export const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export const headers={"Cache-Control":"private,no-store"};
export const fail=(error:string,status=400)=>NextResponse.json({error},{status,headers});
export const primaryOrg="00000000-0000-4000-8000-000000000241";
export const textValid=(v:unknown,min:number,max:number):v is string=>typeof v==="string"&&v.trim().length>=min&&v.length<=max;
