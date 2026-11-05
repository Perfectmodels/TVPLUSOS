"use client";

import { useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { BrandLoader } from "@/components/brand-loader";
import {
  canAccessGuestStation,
  canAccessProductionModule,
  type GuestStation,
  type ProductionModule,
} from "@/lib/production";
import { useTeamStore } from "@/lib/store";

export function ProductionModuleGate({
  module,
  station,
  children,
}: {
  module?: ProductionModule;
  station?: GuestStation;
  children: ReactNode;
}) {
  const router = useRouter();
  const appRole = useTeamStore((state) => state.appRole);
  const roleMetiers = useTeamStore((state) => state.roleMetiers);
  const loaded = useTeamStore((state) => state.loaded);
  const allowed =
    station !== undefined
      ? canAccessGuestStation(appRole, roleMetiers, station)
      : module !== undefined && canAccessProductionModule(appRole, roleMetiers, module);

  useEffect(() => {
    if (loaded && !allowed) {
      router.replace(appRole === "admin" ? "/admin" : "/equipes");
    }
  }, [allowed, appRole, loaded, router]);

  if (!loaded || !allowed) return <BrandLoader />;
  return children;
}
