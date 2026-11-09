import { EditorialDirectory } from "@/components/editorial-directory";
import { ProductionModuleGate } from "@/components/production-module-gate";

export default function EditorialDirectoryPage() {
  return <ProductionModuleGate module="tasks"><EditorialDirectory /></ProductionModuleGate>;
}
