import { notFound } from "next/navigation";
import { RoleDashboard } from "@/components/role-dashboard";
import { ROLES } from "@/lib/roles";

export function generateStaticParams() {
  return ROLES.map((r) => ({ role: r.key }));
}

export default function RolePage({ params }: { params: { role: string } }) {
  const config = ROLES.find((r) => r.key === params.role);
  if (!config) notFound();
  return <RoleDashboard key={config.key} config={config} />;
}
