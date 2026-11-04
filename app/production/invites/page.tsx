import { GuestSupervision } from "@/components/guest-supervision";
import { ProductionModuleGate } from "@/components/production-module-gate";

export default function GuestSupervisionPage() {
  return (
    <ProductionModuleGate module="guests">
      <GuestSupervision />
    </ProductionModuleGate>
  );
}
