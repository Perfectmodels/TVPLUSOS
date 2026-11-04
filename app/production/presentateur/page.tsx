import { ConductorWorkspace } from "@/components/conductor-workspace";
import { ProductionModuleGate } from "@/components/production-module-gate";

export default function PresenterConductorPage() {
  return (
    <ProductionModuleGate module="presenter">
      <ConductorWorkspace mode="presenter" />
    </ProductionModuleGate>
  );
}
