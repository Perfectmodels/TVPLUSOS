import "server-only";
import type {SupabaseClient} from "@supabase/supabase-js";

export async function guestPassKey(client:SupabaseClient):Promise<string>{
 const configured=process.env.GUEST_QR_SECRET;
 if(configured&&configured.length>=32)return configured;
 const {data,error}=await client.rpc("tvplus_guest_pass_key");
 if(error||typeof data!=="string"||data.length<32)throw new Error("Signature du pass indisponible.");
 return data;
}
