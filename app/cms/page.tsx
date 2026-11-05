import { CmsWorkspace } from "@/components/cms-workspace";
import { ProductionModuleGate } from "@/components/production-module-gate";

export default function CmsPage() {
  return (
    <ProductionModuleGate module="cms">
      <CmsWorkspace />
    </ProductionModuleGate>
  );
}
