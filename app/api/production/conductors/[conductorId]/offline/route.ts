import {GET as readEdition} from "../route";
import {authorizeProduction} from "@/lib/admin-api";
import {offlineRundown} from "@/lib/offline-rundown";
export const dynamic="force-dynamic";
export async function GET(request:Request,context:{params:{conductorId:string}}){
 // Export to disk only for authorized editorial or presenter roles, not a terrain-only account.
 const a=await authorizeProduction(request,["writing","presenter"]);if("response" in a)return a.response;
 const r=await readEdition(request,context);if(!r.ok)return r;
 const data=await r.json();
 if(!data.conductor||!Array.isArray(data.subjects))return new Response("Conducteur indisponible",{status:503});
 const html=offlineRundown(data.conductor,data.subjects,new Date().toISOString());
 return new Response(html,{headers:{"Content-Type":"text/html; charset=utf-8","Content-Disposition":'attachment; filename="conducteur-secours-'+context.params.conductorId+'.html"',"Cache-Control":"private,no-store","X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'none'; form-action 'none'; base-uri 'none'"}});
}
