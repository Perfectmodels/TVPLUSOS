import { NextResponse } from "next/server";
import { authorizeAdmin } from "@/lib/admin-api";
import { isWorkDate } from "@/lib/newsroom";

export const dynamic = "force-dynamic";
export async function GET(request:Request){
  const auth=await authorizeAdmin(request);
  if("response" in auth) return auth.response;
  const client=auth.client;
  const date=new URL(request.url).searchParams.get("date")||"";
  const anchor=Date.parse(date+"T00:00:00Z");
  if(!isWorkDate(date)||!Number.isFinite(anchor)) return NextResponse.json({error:"Date invalide"},{status:400});
  const days=Array.from({length:30},(_,i)=>new Date(anchor+(i-29)*86400000).toISOString().slice(0,10));
  const end=new Date(anchor+86400000).toISOString().slice(0,10);
  async function counts(table:string,field:string,calendar=false){
    const buckets:Record<string,number>=Object.fromEntries(days.map(d=>[d,0]));
    const suffix=calendar?"":"T00:00:00+01:00";
    for(let start=0;start<20000;start+=500){
      let query=client.from(table).select(field).gte(field,days[0]+suffix).lt(field,end+suffix);
      if(table!=="editorial_watch_items") query=query.is("archived_at",null);
      const {data,error}=await query.order(field).order("id").range(start,start+499);
      if(error||!data) return null;
      for(const row of data){
        const value=(row as unknown as Record<string,unknown>)[field];
        if(typeof value!=="string"||!Number.isFinite(Date.parse(value))) continue;
        const key=calendar?value.slice(0,10):new Date(Date.parse(value)+3600000).toISOString().slice(0,10);
        if(key in buckets) buckets[key]++;
      }
      if(data.length<500) return days.map(d=>buckets[d]);
    }
    return null;
  }
  const [subjects,watch,shows]=await Promise.all([
    counts("production_subjects","created_at"),counts("editorial_watch_items","detected_at"),counts("production_conductors","air_date",true)
  ]);
  return NextResponse.json({days,subjects,watch,shows},{headers:{"Cache-Control":"private, no-store"}});
}
