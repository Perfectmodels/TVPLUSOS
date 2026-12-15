import { ConductorWorkspace } from "@/components/conductor-workspace";
import { ProductionModuleGate } from "@/components/production-module-gate";
export default function Page({params}:{params:{conductorId:string}}){return <ProductionModuleGate module="writing"><ConductorWorkspace key={params.conductorId} mode="writing" studioId={params.conductorId}/></ProductionModuleGate>}
