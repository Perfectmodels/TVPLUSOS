import { ProductionModuleGate } from "@/components/production-module-gate";
import { ProductionOverview } from "@/components/production-overview";

export default function ProductionDashboardPage() {
  return (
    <ProductionModuleGate module="overview">
      <ProductionOverview />
    </ProductionModuleGate>
  );
}
