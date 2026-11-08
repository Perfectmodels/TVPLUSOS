import { WatchDraftEditor } from "@/components/watch-draft-editor";
import { ProductionModuleGate } from "@/components/production-module-gate";

export default function WatchDraftPage({ params }: { params: { itemId: string } }) {
  return (
    <ProductionModuleGate module="editorial">
      <WatchDraftEditor itemId={params.itemId} />
    </ProductionModuleGate>
  );
}
