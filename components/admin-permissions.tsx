"use client";

import Link from "next/link";
import { useState } from "react";
import { PageHeader } from "@/components/page-header";
import { canAccessProductionModule, type ProductionModule } from "@/lib/production";
import { ROLES } from "@/lib/roles";

const modules: { key: ProductionModule; label: string }[] = [
  { key: "overview", label: "Pilotage" }, { key: "editorial", label: "Veille" }, { key: "newsroom", label: "Sujets" },
  { key: "tasks", label: "Conférences" }, { key: "writing", label: "Conducteurs" }, { key: "timeline", label: "Production" },
  { key: "presenter", label: "Présentation" }, { key: "cms", label: "CMS" }, { key: "digital", label: "Digital" },
  { key: "archives", label: "Archives" }, { key: "guests", label: "Invités" }, { key: "reports", label: "Rapports" },
];

export function AdminPermissions() {
  const [search, setSearch] = useState("");
  const roles = ROLES.filter((role) => role.label.toLocaleLowerCase("fr").includes(search.toLocaleLowerCase("fr")));
  return <>
    <PageHeader eyebrow="Collaborateurs / Gouvernance des accès" title="Fonctions et permissions" description="Consultez les fonctions existantes et les accès aux modules effectivement appliqués dans TV+A OS." actions={<Link href="/admin" className="rounded-xl bg-navy px-4 py-3 text-sm font-semibold text-white">Gérer les fonctions des comptes →</Link>} />
    <div className="space-y-6 p-5 lg:p-8">
      <section className="rounded-xl border border-blue-100 bg-blue-50 p-5 text-sm leading-6 text-blue-900"><h2 className="font-bold">Règles actuelles</h2><p className="mt-2">Un compte peut cumuler plusieurs fonctions. Les droits métier sont la réunion des accès associés à ces fonctions. Le niveau administrateur est attribué séparément ; un poste de direction ne confère pas ce niveau.</p><p className="mt-2">Cette matrice décrit l’accès aux modules. Les autorisations de création, modification, validation, affectation et publication sont vérifiées séparément dans les API.</p></section>
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white"><div className="border-b border-slate-100 p-5"><h2 className="font-bold text-navy">Matrice d’accès par fonction</h2><label className="mt-3 block text-sm text-slate-600">Rechercher une fonction<input value={search} onChange={(event) => setSearch(event.target.value)} className="mt-1 w-full max-w-md rounded-xl border border-slate-200 px-3 py-2.5" placeholder="Journaliste, présentateur, direction…" /></label></div>
        <div className="overflow-x-auto"><table className="w-full text-left text-xs"><caption className="sr-only">Accès aux modules pour chaque fonction d’un compte actif sans niveau administrateur</caption><thead className="bg-slate-50"><tr><th scope="col" className="p-3">Fonction métier</th>{modules.map((module) => <th key={module.key} scope="col" className="p-3">{module.label}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{roles.map((role) => <tr key={role.key}><th scope="row" className="whitespace-nowrap p-3 text-sm font-semibold text-navy">{role.label}</th>{modules.map((module) => { const allowed = canAccessProductionModule("rh", [role.key], module.key); return <td key={module.key} className="p-3"><span className={allowed ? "font-semibold text-emerald-700" : "text-slate-400"}>{allowed ? "Autorisé" : "—"}</span></td>; })}</tr>)}</tbody></table></div>
        {!roles.length && <p className="p-5 text-sm text-slate-500">Aucune fonction ne correspond à la recherche.</p>}
      </section>
      <section className="rounded-xl border border-slate-200 bg-white p-5"><h2 className="font-bold text-navy">Évolution de la gouvernance</h2><p className="mt-2 text-sm leading-6 text-slate-600">La création de fonctions personnalisées, le réglage indépendant des huit permissions d’action et la distinction technique entre administrateur et superadministrateur nécessitent une évolution du modèle d’autorisation. Ces réglages ne sont pas encore modifiables depuis cette page.</p><div className="mt-3 flex flex-wrap gap-2">{["Consulter", "Créer", "Modifier", "Valider", "Affecter", "Publier", "Administrer", "Exporter"].map((label) => <span key={label} className="rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-600">{label}</span>)}</div></section>
    </div>
  </>;
}
