import { ConductorWorkspace } from "@/components/conductor-workspace";
import { ProductionModuleGate } from "@/components/production-module-gate";

export default function WritingConductorPage() {
  return (
    <ProductionModuleGate module="writing">
      <ConductorWorkspace mode="writing" />
    </ProductionModuleGate>
  );
}
