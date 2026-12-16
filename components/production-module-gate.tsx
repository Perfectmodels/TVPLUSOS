"use client";

import { type ReactNode } from "react";
import { AccessDenied } from "@/components/access-denied";
import { BrandLoader } from "@/components/brand-loader";
import {
  canAccessGuestStation,
  canAccessProductionModule,
  type GuestStation,
  type ProductionModule,
} from "@/lib/production";
import {canAccessAntennaDesk,type AntennaDesk} from "@/lib/antenna-access";
import { useTeamStore } from "@/lib/store";

export function ProductionModuleGate({
  module,
  station,
  desk,
  children,
}: {
  module?: ProductionModule;
  station?: GuestStation;
  desk?: AntennaDesk;
  children: ReactNode;
}) {
  const appRole = useTeamStore((state) => state.appRole);
  const roleMetiers = useTeamStore((state) => state.roleMetiers);
  const denied=useTeamStore(s=>s.deniedModules);
  const loaded = useTeamStore((state) => state.loaded);
  const allowed =
    desk!==undefined?canAccessAntennaDesk(appRole,roleMetiers,desk,denied):station !== undefined
      ? canAccessGuestStation(appRole, roleMetiers, station,denied)
      : module !== undefined && canAccessProductionModule(appRole, roleMetiers, module,denied);

  if (!loaded) return <BrandLoader />;
  if (!allowed) return <AccessDenied />;
  return children;
}
