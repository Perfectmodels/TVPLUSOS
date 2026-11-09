"use client";

import Link from "next/link";
import { ProductionOverview } from "@/components/production-overview";
import { AdminControlCenter } from "@/components/admin-control-center";
import { DigitalWorkspace } from "@/components/digital-workspace";
import { CentralIndicators } from "@/components/central-indicators";
import { ExecutiveDashboard } from "@/components/executive-dashboard";
import { ChiefEditorDashboard } from "@/components/chief-editor-dashboard";
import { JournalistDashboard } from "@/components/journalist-dashboard";
import { PresenterDashboard } from "@/components/presenter-dashboard";
import { PageHeader } from "@/components/page-header";
import { canAccessProductionModule, type ProductionModule } from "@/lib/production";
import { ROLES } from "@/lib/roles";
import { useTeamStore } from "@/lib/store";

const shortcuts: { module: ProductionModule; href: string; title: string; description: string }[] = [
  { module: "newsroom", href: "/redaction/suivi", title: "Mes sujets", description: "Proposer un sujet et suivre les étapes de production." },
  { module: "editorial", href: "/veille", title: "Veille éditoriale", description: "Consulter les informations collectées et préparer un article." },
  { module: "tasks", href: "/redaction", title: "Conférences et missions", description: "Consulter les décisions, les affectations et les tâches." },
  { module: "cms", href: "/cms", title: "Articles", description: "Créer, rédiger et gérer les contenus éditoriaux." },
  { module: "digital", href: "/numerique", title: "Publications numériques", description: "Préparer les publications et suivre leur diffusion." },
  { module: "timeline", href: "/production/edition", title: "Production", description: "Consulter les sujets affectés et leur état d’avancement." },
  { module: "presenter", href: "/production/presentateur", title: "Présentation", description: "Préparer les textes et consulter le conducteur." },
];

export function DashboardHome() {
  const appRole = useTeamStore((state) => state.appRole);
  const roles = useTeamStore((state) => state.roleMetiers);
  const name = useTeamStore((state) => state.nomUtilisateur);
  if (appRole === "admin") return <AdminControlCenter />;
  if (roles.length === 1 && roles[0] === "community_manager") return <DigitalWorkspace />;
  if (roles.includes("president_directeur_general")) return <ExecutiveDashboard />;
  if (roles.length === 1 && roles.includes("chef_edition")) return <ChiefEditorDashboard />;
  if (roles.length === 1 && (roles[0] === "journaliste" || roles[0] === "correspondant")) return <JournalistDashboard />;
  if (roles.length === 1 && roles[0] === "presentateur") return <PresenterDashboard />;
  if (canAccessProductionModule(appRole, roles, "overview")) return <ProductionOverview />;
  return <>
    <PageHeader eyebrow="TV+ Afrique · Mon espace" title={`Bonjour ${name || "à l’équipe"}`} description="Vos indicateurs, vos outils et vos opérations métier." />
    <div className="space-y-6 p-5 sm:p-8">
      <CentralIndicators showChart={false} />
      <section><h2 className="mb-4 text-lg font-bold text-navy">Mes outils de travail</h2><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {shortcuts.filter((item) => canAccessProductionModule(appRole, roles, item.module)).map((item) => <Link key={item.href} href={item.href} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm hover:border-blue-300"><h3 className="font-bold text-navy">{item.title} →</h3><p className="mt-2 text-sm text-slate-600">{item.description}</p></Link>)}
        {ROLES.filter((role) => roles.includes(role.key)).map((role) => <Link key={role.key} href={`/roles/${role.key}`} className="rounded-xl border border-blue-200 bg-blue-50 p-5"><h3 className="font-bold text-navy">Espace {role.label} →</h3><p className="mt-2 text-sm text-slate-600">Créer, modifier et suivre les tâches de votre fonction.</p></Link>)}
        {(appRole === "rh" || appRole === "pointeur") && <Link href="/equipes" className="rounded-xl border border-slate-200 bg-white p-5 font-bold text-navy">Équipes et pointage →</Link>}
      </div></section>
    </div>
  </>;
}
