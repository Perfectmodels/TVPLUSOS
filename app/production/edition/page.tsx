import { ConductorWorkspace } from "@/components/conductor-workspace";
import { ProductionModuleGate } from "@/components/production-module-gate";

export default function EditorialTimelinePage() {
  return (
    <ProductionModuleGate module="timeline">
      <ConductorWorkspace mode="timeline" />
    </ProductionModuleGate>
  );
}
