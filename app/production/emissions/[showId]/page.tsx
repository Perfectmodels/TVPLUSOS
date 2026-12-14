import { OperationsStats } from "@/components/operations-stats";
import { ProductionModuleGate } from "@/components/production-module-gate";
export default function Page({params,searchParams}:{params:{showId:string};searchParams:{from?:string;to?:string}}){
  return <ProductionModuleGate module="reports"><OperationsStats mode="shows" showId={params.showId} initialFrom={typeof searchParams.from==="string"?searchParams.from:undefined} initialTo={typeof searchParams.to==="string"?searchParams.to:undefined}/></ProductionModuleGate>;
}
