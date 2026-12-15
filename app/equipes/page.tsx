"use client";

import { useState } from "react";
import Link from "next/link";
import { AddMemberForm } from "@/components/add-member-form";
import { MembersTable } from "@/components/members-table";
import { PageHeader } from "@/components/page-header";
import { ROLES } from "@/lib/roles";
import { canManage, useTeamStore } from "@/lib/store";
import type { RoleKey } from "@/lib/types";

export default function EquipesPage() {
  const members = useTeamStore((s) => s.members);
  const appRole = useTeamStore((s) => s.appRole);
  const gerer = canManage(appRole);
  const load=useTeamStore(s=>s.load);
  const syncError=useTeamStore(s=>s.error);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<RoleKey | "all">("all");
  const [showForm, setShowForm] = useState(false);

  const q = search.trim().toLowerCase();
  const filtered = members.filter(
    (m) =>
      (roleFilter === "all" || (m.fonctionsMetier??[m.role]).includes(roleFilter)) &&
      (!q || m.nom.toLowerCase().includes(q) || m.email.toLowerCase().includes(q) || (m.matricule??"").toLowerCase().includes(q)),
  );

  return (
    <>
      <PageHeader
        eyebrow="Administration"
        title="Toutes les équipes"
        description={`${members.length} membres répartis dans ${ROLES.length} équipes du groupe`}
        actions={
          gerer && (
            <button
              onClick={() => setShowForm((v) => !v)}
              className="min-h-11 rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white hover:bg-navy-3"
            >
              {showForm ? "Fermer" : "+ Nouveau membre"}
            </button>
          )
        }
      />

      <div className="mobile-content space-y-6 p-8">
        {syncError&&<p role="alert" className="rounded-lg bg-red-50 p-3 text-red-800">{syncError} <button onClick={()=>void load()}>Réessayer</button></p>}
        <button className="rounded-lg border bg-white px-4 py-2" onClick={()=>void load()}>Actualiser l’annuaire</button>
        {gerer&&<Link href="/collaborateurs" className="inline-flex rounded-xl bg-navy px-4 py-3 text-sm font-semibold text-white">Ouvrir la gestion complète du personnel →</Link>}
        <div className="overflow-hidden rounded-card border border-slate-200 bg-white shadow-sm">
          {gerer && showForm && <AddMemberForm onDone={() => setShowForm(false)} />}

          <div className="mobile-toolbar flex flex-wrap items-center gap-3 border-b border-slate-200 p-5">
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Rechercher un nom ou un e-mail..."
              className="min-w-0 min-h-11 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-accent focus:outline-none sm:min-w-[260px]"
            />
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as RoleKey | "all")}
              className="min-h-11 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="all">Toutes les équipes</option>
              {ROLES.map((r) => (
                <option key={r.key} value={r.key}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>

          <MembersTable members={filtered} editable={gerer} />
        </div>
      </div>
    </>
  );
}
