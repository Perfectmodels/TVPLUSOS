import { EditorialReports } from "@/components/editorial-reports";
import { ProductionModuleGate } from "@/components/production-module-gate";

export default function EditorialReportsPage() {
  return (
    <ProductionModuleGate module="reports">
      <EditorialReports />
    </ProductionModuleGate>
  );
}
