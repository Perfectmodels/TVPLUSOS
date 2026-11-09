import { ProductionModuleGate } from "@/components/production-module-gate";
import { ProductionOverview } from "@/components/production-overview";

export default function ProductionSupervisionPage() {
  return <ProductionModuleGate module="overview"><ProductionOverview title="Supervision de production" /></ProductionModuleGate>;
}
