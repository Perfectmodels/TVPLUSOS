import { notFound } from "next/navigation";
import { GuestScanner } from "@/components/guest-scanner";
import { ProductionModuleGate } from "@/components/production-module-gate";
import { isGuestStation } from "@/lib/production";

export default function GuestStationPage({ params }: { params: { station: string } }) {
  if (!isGuestStation(params.station)) notFound();
  return (
    <ProductionModuleGate station={params.station}>
      <GuestScanner station={params.station} />
    </ProductionModuleGate>
  );
}
