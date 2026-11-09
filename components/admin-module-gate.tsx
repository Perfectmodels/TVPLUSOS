"use client";
import { type ReactNode } from "react";
import { AccessDenied } from "@/components/access-denied";
import { BrandLoader } from "@/components/brand-loader";
import { useTeamStore } from "@/lib/store";

export function AdminModuleGate({ children }: { children: ReactNode }) {
  const loaded = useTeamStore((state) => state.loaded);
  const role = useTeamStore((state) => state.appRole);
  if (!loaded) return <BrandLoader />;
  return role === "admin" ? children : <AccessDenied />;
}
