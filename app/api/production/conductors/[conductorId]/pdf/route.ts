import {GET as readEdition} from "../route";
import {conductorPdf} from "@/lib/conductor-pdf";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function GET(request:Request,context:{params:{conductorId:string}}){
 const r=await readEdition(request,context);if(!r.ok)return r;
 const data=await r.json();
 if(!data.conductor||!Array.isArray(data.subjects))return new Response("Conducteur indisponible",{status:503});
 const pdf=conductorPdf(data.conductor,data.subjects);
 return new Response(new Uint8Array(pdf),{headers:{"Content-Type":"application/pdf","Content-Disposition":'attachment; filename="conducteur-'+data.conductor.air_date+'.pdf"',"Cache-Control":"private,no-store","X-Content-Type-Options":"nosniff"}});
}