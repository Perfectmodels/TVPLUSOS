"use client";

import { ROLE_BY_KEY } from "@/lib/roles";
import { presenceOf, PRESENCE_STYLE } from "@/lib/presence";
import { useTeamStore } from "@/lib/store";
import type { Member, Statut } from "@/lib/types";
import { cn } from "@/lib/utils";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { useState } from "react";

const STATUT_LABEL: Record<Statut, string> = {
  actif: "Actif",
  conge: "En congé",
  inactif: "Inactif",
};

export function MembersTable({
  members,
  showPresence = false,
  editable = false,
}: {
  members: Member[];
  showPresence?: boolean;
  editable?: boolean;
}) {
  const [memberToRemove, setMemberToRemove] = useState<Member | null>(null);
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const pointages = useTeamStore((s) => s.pointages);
  const updateMember = useTeamStore((s) => s.updateMember);
  const removeMember = useTeamStore((s) => s.removeMember);

  if (members.length === 0) {
    return (
      <div className="px-6 py-10 text-center text-sm text-slate-500">
        Aucun membre ne correspond à ces critères.
      </div>
    );
  }

  return (
    <>
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
          <tr>
            <th className="px-5 py-3 font-semibold">Nom</th>
            <th className="px-5 py-3 font-semibold">Équipe</th>
            <th className="px-5 py-3 font-semibold">Contact</th>
            <th className="px-5 py-3 font-semibold">Statut</th>
            {showPresence && <th className="px-5 py-3 font-semibold">Présence</th>}
            {editable && <th className="px-5 py-3 text-right font-semibold">Actions</th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {members.map((m) => {
            const presence = presenceOf(m, pointages[m.id]);
            return (
              <tr key={m.id} className="hover:bg-slate-50">
                <td className="px-5 py-3">
                  <div className="font-semibold text-navy">{m.nom}</div>{m.matricule&&<div className="text-xs text-slate-500">{m.matricule}</div>}
                </td>
                <td className="px-5 py-3 text-slate-600">{(m.fonctionsMetier??[m.role]).map(r=>ROLE_BY_KEY[r].label).join(" · ")}</td>
                <td className="px-5 py-3">
                  <div className="text-slate-700">{m.email}</div>
                  <div className="font-mono text-xs text-slate-500">{m.telephone}</div>
                </td>
                <td className="px-5 py-3">
                  {editable ? (
                    <select
                      value={m.statut}
                      onChange={(e) =>
                        updateMember(m.id, { statut: e.target.value as Statut })
                      }
                      className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-sm"
                    >
                      {(Object.keys(STATUT_LABEL) as Statut[]).map((s) => (
                        <option key={s} value={s}>
                          {STATUT_LABEL[s]}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span className="text-slate-700">{STATUT_LABEL[m.statut]}</span>
                  )}
                </td>
                {showPresence && (
                  <td className="px-5 py-3">
                    <span
                      className={cn(
                        "rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset",
                        PRESENCE_STYLE[presence].className,
                      )}
                    >
                      {PRESENCE_STYLE[presence].label}
                    </span>
                  </td>
                )}
                {editable && (
                  <td className="px-5 py-3 text-right">
                    <button
                      onClick={() => { setRemoveError(null); setMemberToRemove(m); }}
                      className="rounded-lg px-3 py-1.5 text-xs font-semibold text-rec hover:bg-red-50"
                    >
                      Supprimer
                    </button>
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
      <ConfirmDialog
        open={!!memberToRemove}
        title="Retirer ce membre ?"
        description={memberToRemove ? `Le compte ${memberToRemove.nom} sera retiré de l’équipe. Ses pointages associés seront également supprimés.` : "Cette action est définitive."}
        confirmLabel="Retirer le membre"
        pending={removing}
        error={removeError}
        onCancel={() => { setRemoveError(null); setMemberToRemove(null); }}
        onConfirm={() => {
          if (!memberToRemove) return;
          setRemoveError(null);
          setRemoving(true);
          void removeMember(memberToRemove.id)
            .then(() => setMemberToRemove(null))
            .catch((error: unknown) => setRemoveError(error instanceof Error ? error.message : "Impossible de retirer ce membre."))
            .finally(() => setRemoving(false));
        }}
      />
    </>
  );
}
