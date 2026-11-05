import { EditorialWorkspace } from "@/components/editorial-workspace";
import { ProductionModuleGate } from "@/components/production-module-gate";

export default function EditorialIntakePage() {
  return (
    <ProductionModuleGate module="editorial">
      <EditorialWorkspace />
    </ProductionModuleGate>
  );
}
