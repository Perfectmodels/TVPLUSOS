import {createClient} from "npm:@supabase/supabase-js@2.118.0";
const feeds=[
["Gabon Media Time","https://gabonmediatime.com/feed/","Gabon"],
["Gabon Actu","https://gabonactu.com/feed/","Gabon"],
["Gabonreview","https://www.gabonreview.com/feed/","Gabon"],
["Direct Infos Gabon","https://directinfosgabon.com/feed/","Gabon"],
["Gabon Matin","https://gabonmatin.com/feed/","Gabon"],
["Infos Gabon","https://fr.infosgabon.com/feed/","Gabon"],
["Gabonews","https://www.gabonews.com/spip.php?page=backend","Gabon"],
["Agence gabonaise de presse","https://agpgabon.ga/feed/","Gabon"],
["Africanews","https://fr.africanews.com/feed/rss","Afrique"],
["AllAfrica","https://fr.allafrica.com/tools/headlines/rdf/latest/headlines.rdf","Afrique"],
["RFI Afrique","https://www.rfi.fr/fr/afrique/rss","Afrique"]
] as const;
const plain=(s:string)=>s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,"$1").replace(/&amp;/g,"&").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&nbsp;/g," ").replace(/<[^>]+>/g," ").replace(/\s+/g," ").trim();
const tag=(xml:string,key:string)=>new RegExp("<"+key+"(?:\\s[^>]*)?>([\\s\\S]*?)</"+key+">","i").exec(xml)?.[1]??"";
const hash=async(s:string)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s)))).map(b=>b.toString(16).padStart(2,"0")).join("");
const json=(value:unknown,status=200)=>Response.json(value,{status,headers:{"Cache-Control":"no-store"}});
async function fetchFeed(f:typeof feeds[number]){
 const r=await fetch(f[1],{redirect:"error",headers:{"Accept":"application/rss+xml, application/atom+xml, application/xml, text/xml","User-Agent":"TV+A OS Editorial Watch/1.0"},signal:AbortSignal.timeout(10000)});
 if(!r.ok||!r.body)throw Error("HTTP "+r.status);
 const reader=r.body.getReader(),decoder=new TextDecoder();let xml="",size=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>1500000)throw Error("Feed too large");xml+=decoder.decode(value,{stream:true});}xml+=decoder.decode();}
 finally{await reader.cancel().catch(()=>{});}
 const items=[...xml.matchAll(/<(item|entry)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/gi)].slice(0,25);
 if(!items.length)throw Error("No items");
 const rows=[];
 for(const [, ,body] of items){
  const title=plain(tag(body,"title")).slice(0,300);
  const raw=plain(tag(body,"link"))||/<link\b[^>]*\bhref=["']([^"']+)["']/i.exec(body)?.[1]||"";
  let url:URL;try{url=new URL(raw.replace(/&amp;/g,"&"));if(!["https:","http:"].includes(url.protocol)||url.username||url.password)continue;}catch{continue;}
  if(!title||url.href.length>2048)continue;
  url.hash=""; for(const k of [...url.searchParams.keys()])if(/^utm_|^fbclid$|^gclid$/i.test(k))url.searchParams.delete(k);
  const source_url=url.href,summary=plain(tag(body,"description")||tag(body,"summary")||tag(body,"content:encoded")).slice(0,6500),date=plain(tag(body,"pubDate")||tag(body,"published")||tag(body,"dc:date")||tag(body,"updated"));
  rows.push({ingest_key:await hash(source_url),title,summary,content:summary,source_url,source_label:f[0],country:f[2],published_at:Number.isFinite(Date.parse(date))?new Date(date).toISOString():null,status:"nouveau",reliability:"inconnue",urgency:"normale"});
 }
 return rows;
}
Deno.serve(async req=>{
 if(req.method!=="POST")return json({error:"Method not allowed"},405);
 const token=req.headers.get("authorization")?.replace(/^Bearer /,"")??"";
 if(!/^[a-f0-9-]{72}$/.test(token))return json({error:"Unauthorized"},401);
 const db=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,{auth:{persistSession:false,autoRefreshToken:false}});
 const claim=await db.rpc("claim_watch_collection",{p_secret:token});
 if(claim.error||claim.data!==true)return json({error:"Unauthorized or collection recently started"},429);
 let found=0,inserted=0;const sources:{name:string;count:number;ok:boolean}[]=[];
 try{
  const batches=await Promise.allSettled(feeds.map(fetchFeed));
  const unique=new Map<string,Awaited<ReturnType<typeof fetchFeed>>[number]>();
  batches.forEach((b,i)=>{if(b.status==="fulfilled"){found+=b.value.length;sources.push({name:feeds[i][0],count:b.value.length,ok:b.value.length>0});for(const row of b.value)if(!unique.has(row.ingest_key))unique.set(row.ingest_key,row);}else sources.push({name:feeds[i][0],count:0,ok:false});});
  const rows=[...unique.values()];
  if(rows.length){const saved=await db.from("editorial_watch_items").upsert(rows,{onConflict:"ingest_key",ignoreDuplicates:true}).select("id");if(saved.error)throw Error("Database write failed");inserted=saved.data?.length??0;}
  const result={found,inserted,sources,success:sources.some(s=>s.ok)};
  const state=await db.from("watch_collection_state").update({last_finished_at:new Date().toISOString(),last_result:result}).eq("id",1);
  if(state.error)throw Error("State update failed");
  return json(result,result.success?200:502);
 }catch{await db.from("watch_collection_state").update({last_finished_at:new Date().toISOString(),last_result:{success:false,found,inserted,sources,error:"Collection failed"}}).eq("id",1);return json({error:"Collection failed"},502);}
});