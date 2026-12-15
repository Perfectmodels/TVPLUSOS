import type {SupabaseClient} from "@supabase/supabase-js";
export async function activateAudience(client:SupabaseClient,id:string,date:string){
 const end=Date.parse(date+"T23:59:59+01:00");
 const expires_at=new Date(Math.max(Date.now()+48*3600000,(end||0)+24*3600000)).toISOString();
 return client.from("production_audience_links").upsert({conductor_id:id,enabled:true,expires_at},{onConflict:"conductor_id"}).select("token,expires_at").single();
}
export async function linkNewEdition(client:SupabaseClient,edition:{id:string;air_date:string}){
 try{return !(await activateAudience(client,edition.id,edition.air_date)).error}catch{return false}
}