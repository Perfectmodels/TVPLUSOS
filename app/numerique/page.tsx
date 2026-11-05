import { DigitalWorkspace } from "@/components/digital-workspace";
import { ProductionModuleGate } from "@/components/production-module-gate";

export default function DigitalPage() {
  return (
    <ProductionModuleGate module="digital">
      <DigitalWorkspace />
    </ProductionModuleGate>
  );
}
