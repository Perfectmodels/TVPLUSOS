import { ProductionModuleGate } from "@/components/production-module-gate";
import { OpusClipStudio } from "@/components/opusclip-studio";

export default function OpusClipPage() {
  return <ProductionModuleGate module="digital"><OpusClipStudio /></ProductionModuleGate>;
}
