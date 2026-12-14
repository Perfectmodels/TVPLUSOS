// Standalone Cloudflare Worker, not a Vercel function. No database or cron.
const feeds={"gmt":"https://gabonmediatime.com/feed/","gabon-actu":"https://gabonactu.com/feed/","gabonreview":"https://www.gabonreview.com/feed/","directinfos":"https://directinfosgabon.com/feed/","gabon-matin":"https://gabonmatin.com/feed/","infosgabon":"https://fr.infosgabon.com/feed/","gabonews":"https://www.gabonews.com/spip.php?page=backend","agp":"https://agpgabon.ga/feed/","africanews":"https://fr.africanews.com/feed/rss","allafrica":"https://fr.allafrica.com/tools/headlines/rdf/latest/headlines.rdf","rfi-afrique":"https://www.rfi.fr/fr/afrique/rss"};
export default {async fetch(request,env){
 const origin=request.headers.get("Origin")||"";
 const allowed=(env.ALLOWED_ORIGINS||"").split(",").map(x=>x.trim());
 if(!origin||!allowed.includes(origin))return new Response("Forbidden",{status:403});
 const headers={"Access-Control-Allow-Origin":origin,"Vary":"Origin","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};
 if(request.method!=="GET")return new Response("Method not allowed",{status:405,headers});
 const id=new URL(request.url).searchParams.get("feed");
 if(!id||!Object.hasOwn(feeds,id))return new Response("Unknown feed",{status:404,headers});
 try{
 const res=await fetch(feeds[id],{redirect:"error",signal:AbortSignal.timeout(8000),headers:{Accept:"application/rss+xml, application/atom+xml, application/xml, text/xml"}});
 if(!res.ok||!res.body)throw Error("Feed unavailable");
 const reader=res.body.getReader();let size=0;const chunks=[];
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>1500000)throw Error("Feed too large");chunks.push(value);}}finally{await reader.cancel().catch(()=>{});}
 return new Response(new Blob(chunks),{headers:{...headers,"Content-Type":"application/xml; charset=utf-8"}});
 }catch{return new Response("Feed unavailable",{status:502,headers});}
}};
