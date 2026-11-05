import { EditorialGovernance } from "@/components/editorial-governance";
import { ProductionModuleGate } from "@/components/production-module-gate";

export default function EditorialGovernancePage() {
  return (
    <ProductionModuleGate module="tasks">
      <EditorialGovernance />
    </ProductionModuleGate>
  );
}
