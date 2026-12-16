import { notFound } from "next/navigation";
import { AdminModuleGate } from "@/components/admin-module-gate";
import { AdminRecords } from "@/components/admin-records";
import { AdminControlCenter, AdminServices, RecentActivity } from "@/components/admin-control-center";
import { AdminPermissions } from "@/components/admin-permissions";
import { AdminNotifications } from "@/components/admin-notifications";
import { PageHeader } from "@/components/page-header";

export default function AdministrationPage({ params, searchParams }: { params: { section: string }; searchParams: Record<string, string | string[] | undefined> }) {
  const get = (key: string) => typeof searchParams[key] === "string" ? searchParams[key] as string : undefined;
  const section = params.section;
  let content;
  if (["actions", "dossiers", "recherche"].includes(section)) content = <AdminRecords key={`${section}-${get("filter")}-${get("group")}-${get("date")}-${get("q")}`} mode={section === "actions" ? "actions" : section === "recherche" ? "search" : "records"} initialFilter={get("filter")} initialGroup={get("group")} initialDate={get("date")} initialQuery={get("q")} />;
  else if (section === "centre-de-controle") content = <AdminControlCenter />;
  else if (section === "activite") content = <><PageHeader eyebrow="Administration générale" title="Journal d’activité" description="Historique administratif des opérations enregistrées." /><div className="p-5 lg:p-8"><RecentActivity /></div></>;
  else if (section === "systeme") content = <><PageHeader eyebrow="Administration système" title="Configuration et supervision" description="Configuration observée, état des services et points nécessitant un contrôle." /><div className="p-5 lg:p-8"><AdminServices /></div></>;
  else if (section === "permissions") content = <AdminPermissions />;
  else if (section === "notifications") content = <AdminNotifications />;
  else notFound();
  return <AdminModuleGate>{content}</AdminModuleGate>;
}
