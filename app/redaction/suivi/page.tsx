import { NewsroomWorkspace } from "@/components/newsroom-workspace";
import { ProductionModuleGate } from "@/components/production-module-gate";

export default function NewsroomPage() {
  return <ProductionModuleGate module="newsroom"><NewsroomWorkspace /></ProductionModuleGate>;
}
