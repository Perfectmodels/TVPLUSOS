/** Pagination et masquage des références de la veille, côté serveur uniquement. */
export const WATCH_HISTORY_PAGE_SIZE=100;
export function watchPageParams(url:string){
 const params=new URL(url).searchParams;
 const page=params.get("page")??"1";
 if(!/^[1-9][0-9]{0,3}$/.test(page))throw new Error("Page invalide.");
 const q=(params.get("q")??"").trim();
 if(q.length>100)throw new Error("Recherche trop longue.");
 const status=params.get("status")??"";
 if(status&&!["nouveau","a_examiner","en_verification","retenu","rejete","fusionne","transforme","archive"].includes(status))throw new Error("Statut invalide.");
 // Literal title search: no logical PostgREST expression or arbitrary field from the client.
 return {page:Number(page),q:q.replace(/[\\%_]/g, c=>"\\"+c).replace(/\*/g,""),status};
}
export const WATCH_ROW_SELECT="id,title,content,summary,source_url,source_label,published_at,country,urgency,reliability,status,detected_at,created_by,created_at,updated_at,source_links:editorial_watch_sources(source_id,source:editorial_sources(id,name,source_type,url,country,reliability,confidential,alias,notes,created_at)),verifications:editorial_verifications(id,watch_item_id,method,outcome,notes,evidence_url,verified_by,created_at)" as const;
const record=(x:unknown):Record<string,unknown>|null=>x&&typeof x==="object"&&!Array.isArray(x)?x as Record<string,unknown>:null;
export function visibleWatchRow(item:Record<string,unknown>,manager:boolean){
 const {source_links,verifications,...watch}=item;
 const links=(Array.isArray(source_links)?source_links:[]).map(entry=>{
  const link=record(entry);
  const raw=link?.source;
  return {source_id:link?.source_id,source:record(Array.isArray(raw)&&raw.length===1?raw[0]:raw)};
 });
 // Unknown or inaccessible linked source is treated as confidential, never as public.
 const privateReference=!manager&&(!Array.isArray(source_links)||links.some(l=>!l.source||l.source.confidential!==false));
 const sources=links.flatMap(l=>{
  if(!l.source)return [];
  const {alias,...s}=l.source;
  return [{...s,name:!manager&&s.confidential!==false?alias:s.name,notes:manager?s.notes:"",url:!manager&&s.confidential!==false?"":s.url}];
 });
 return {...watch,source_url:privateReference?"":watch.source_url,source_label:privateReference?"":watch.source_label,
  sourceIds:links.map(l=>l.source_id),sources,
  verifications:(Array.isArray(verifications)?verifications:[]).flatMap(v=>{const r=record(v);return r?[{...r,evidence_url:privateReference?"":r.evidence_url,notes:privateReference?"":r.notes}]:[]})};
}
