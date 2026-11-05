import { EditorialArchiveWorkspace } from "@/components/editorial-archive-workspace";
import { ProductionModuleGate } from "@/components/production-module-gate";

export default function EditorialArchivesPage() {
  return (
    <ProductionModuleGate module="archives">
      <EditorialArchiveWorkspace />
    </ProductionModuleGate>
  );
}
