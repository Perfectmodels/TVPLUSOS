import { OperationsStats } from "@/components/operations-stats";
import { ProductionModuleGate } from "@/components/production-module-gate";
export default function Page({searchParams}:{searchParams:{from?:string;to?:string}}){
  return <ProductionModuleGate module="reports"><OperationsStats mode="reporters"  initialFrom={typeof searchParams.from==="string"?searchParams.from:undefined} initialTo={typeof searchParams.to==="string"?searchParams.to:undefined}/></ProductionModuleGate>;
}
