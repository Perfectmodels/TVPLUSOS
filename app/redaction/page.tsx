import { EditorialGovernance } from "@/components/editorial-governance";
import { ProductionModuleGate } from "@/components/production-module-gate";

export default function EditorialGovernancePage({ searchParams }: { searchParams: { tab?: string } }) {
  const tab = searchParams.tab === "missions" || searchParams.tab === "decisions" ? searchParams.tab : "conferences";
  return (
    <ProductionModuleGate module="tasks">
      <EditorialGovernance initialTab={tab} />
    </ProductionModuleGate>
  );
}
