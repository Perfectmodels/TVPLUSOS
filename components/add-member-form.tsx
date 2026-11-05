"use client";

import { useState, type FormEvent } from "react";
import { ROLES } from "@/lib/roles";
import { useTeamStore } from "@/lib/store";
import type { RoleKey } from "@/lib/types";

const inputClass =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20";

export function AddMemberForm({ onDone }: { onDone: () => void }) {
  const addMember = useTeamStore((s) => s.addMember);
  const [nom, setNom] = useState("");
  const [email, setEmail] = useState("");
  const [telephone, setTelephone] = useState("");
  const [role, setRole] = useState<RoleKey>(ROLES[0].key);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!nom.trim() || !email.trim()) return;
    setSaving(true);
    setError(null);
    try {
      await addMember({ nom: nom.trim(), email: email.trim(), telephone: telephone.trim(), role, statut: "actif" });
      onDone();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Impossible d’ajouter le membre.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="grid gap-4 border-b border-slate-200 bg-slate-50 p-6 md:grid-cols-4">
      <label className="space-y-1">
        <span className="text-xs font-semibold text-slate-600">Nom complet</span>
        <input className={inputClass} value={nom} onChange={(e) => setNom(e.target.value)} required />
      </label>
      <label className="space-y-1">
        <span className="text-xs font-semibold text-slate-600">E-mail</span>
        <input type="email" className={inputClass} value={email} onChange={(e) => setEmail(e.target.value)} required />
      </label>
      <label className="space-y-1">
        <span className="text-xs font-semibold text-slate-600">Téléphone</span>
        <input className={inputClass} value={telephone} onChange={(e) => setTelephone(e.target.value)} />
      </label>
      <label className="space-y-1">
        <span className="text-xs font-semibold text-slate-600">Équipe</span>
        <select className={inputClass} value={role} onChange={(e) => setRole(e.target.value as RoleKey)}>
          {ROLES.map((r) => (
            <option key={r.key} value={r.key}>
              {r.label}
            </option>
          ))}
        </select>
      </label>
      {error && <p role="alert" className="text-sm text-red-700 md:col-span-4">{error}</p>}
      <div className="flex gap-2 md:col-span-4 md:justify-end">
        <button type="button" disabled={saving} onClick={onDone} className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-navy hover:bg-slate-50 disabled:opacity-50">
          Annuler
        </button>
        <button type="submit" disabled={saving} className="rounded-lg bg-navy px-4 py-2 text-sm font-semibold text-white hover:bg-navy-3 disabled:opacity-50">
          {saving ? "Ajout…" : "Ajouter le membre"}
        </button>
      </div>
    </form>
  );
}
