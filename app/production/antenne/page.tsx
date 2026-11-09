import { PresenterDashboard } from "@/components/presenter-dashboard";
import { ProductionModuleGate } from "@/components/production-module-gate";

export default function PresenterAntennaPage() {
  return (
    <ProductionModuleGate module="presenter">
      <PresenterDashboard />
    </ProductionModuleGate>
  );
}