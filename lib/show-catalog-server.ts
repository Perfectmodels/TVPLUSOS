import "server-only";
import type {SupabaseClient} from "@supabase/supabase-js";
import type {Show} from "@/lib/show-catalog";
export type CatalogRow={id:string;name:string;description:string;aliases:string[];start_time:string|null;minutes:number|null;schedule:"week"|"sunday"|null;archived:boolean;updated_at:string};
export const catalogFields="id,name,description,aliases,start_time,minutes,schedule,archived,updated_at";
export function toShow(row:CatalogRow):Show{return {id:row.id,name:row.name,description:row.description,aliases:row.aliases??[],start:row.start_time?.slice(0,5),minutes:row.minutes??undefined,schedule:row.schedule??undefined,archive:row.archived,version:row.updated_at};}
export async function readCatalog(db:SupabaseClient):Promise<Show[]>{
 const r=await db.from("tv_show_catalog").select(catalogFields).order("archived").order("start_time",{nullsFirst:false}).order("name").limit(500);
 if(r.error)throw Error("Catalogue des émissions indisponible.");
 return ((r.data??[]) as CatalogRow[]).map(toShow);
}