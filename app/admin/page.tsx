"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { KpiCard } from "@/components/kpi-card";
import { PageHeader } from "@/components/page-header";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { authenticatedRequest } from "@/lib/api-client";
import { ROLES } from "@/lib/roles";
import { useTeamStore } from "@/lib/store";
import { isAppRole, isRoleKey, type AppRole, type RoleKey } from "@/lib/types";

type Account = {
  id: string;
  email: string;
  nom: string;
  role: AppRole;
  roleMetier: RoleKey | null;
  roleMetiers: RoleKey[];
  createdAt: string;
  emailConfirmedAt: string | null;
};

type Activity = {
  id: string;
  actor_name: string;
  role_key: string;
  action: "create" | "update" | "archive";
  summary: string;
  created_at: string;
};

const ROLE_LABEL: Record<AppRole, string> = {
  admin: "Administrateur",
  rh: "Ressources humaines",
  pointeur: "Pointage",
  en_attente: "En attente",
};

const ROLE_STYLE: Record<AppRole, string> = {
  admin: "bg-violet-50 text-violet-700 ring-violet-600/20",
  rh: "bg-blue-50 text-blue-700 ring-blue-600/20",
  pointeur: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  en_attente: "bg-amber-50 text-amber-700 ring-amber-600/20",
};

const ROLE_OPTIONS = Object.keys(ROLE_LABEL) as AppRole[];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isAccount(value: unknown): value is Account {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.email === "string" &&
    typeof value.nom === "string" &&
    isAppRole(value.role) &&
    (value.roleMetier === null || isRoleKey(value.roleMetier)) &&
    Array.isArray(value.roleMetiers) && value.roleMetiers.every(isRoleKey) &&
    typeof value.createdAt === "string" &&
    (typeof value.emailConfirmedAt === "string" || value.emailConfirmedAt === null)
  );
}

function isActivity(value: unknown): value is Activity {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.actor_name === "string" &&
    typeof value.role_key === "string" &&
    (value.action === "create" || value.action === "update" || value.action === "archive") &&
    typeof value.summary === "string" &&
    typeof value.created_at === "string"
  );
}

function AccountRow({
  account,
  saving,
  onSave,
  onDelete,
}: {
  account: Account;
  saving: boolean;
  onSave: (
    id: string,
    changes: { nom: string; role: AppRole; roleMetiers: RoleKey[] },
  ) => Promise<void>;
  onDelete: (account: Account) => void;
}) {
  const [nom, setNom] = useState(account.nom);
  const [role, setRole] = useState(account.role);
  const [roleMetiers, setRoleMetiers] = useState<RoleKey[]>(account.roleMetiers);
  const sameRoles = (left: RoleKey[], right: RoleKey[]) =>
    left.length === right.length && left.every((item) => right.includes(item));
  const changed =
    nom.trim() !== account.nom || role !== account.role || !sameRoles(roleMetiers, account.roleMetiers);

  useEffect(() => {
    setNom(account.nom);
    setRole(account.role);
    setRoleMetiers(account.roleMetiers);
  }, [account.nom, account.role, account.roleMetiers]);

  return (
    <tr className="align-top hover:bg-slate-50/80">
      <td className="min-w-52 px-5 py-4">
        <input
          aria-label={`Nom de ${account.email}`}
          value={nom}
          maxLength={120}
          onChange={(event) => setNom(event.target.value)}
          className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-navy focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/10"
        />
      </td>
      <td className="min-w-56 px-5 py-4">
        <div className="font-medium text-navy">{account.email}</div>
        <div className="mt-1 text-xs text-slate-500">
          Créé le{" "}
          {new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium" }).format(
            new Date(account.createdAt),
          )}
        </div>
      </td>
      <td className="min-w-48 px-5 py-4">
        <select
          aria-label={`Rôle de ${account.email}`}
          value={role}
          onChange={(event) => {
            const nextRole = isAppRole(event.target.value) ? event.target.value : "en_attente";
            setRole(nextRole);
          }}
          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-accent focus:outline-none"
        >
          {ROLE_OPTIONS.map((option) => (
            <option key={option} value={option}>
              {ROLE_LABEL[option]}
            </option>
          ))}
        </select>
        <span
          className={`mt-2 inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset ${ROLE_STYLE[account.role]}`}
        >
          {account.role === "en_attente" ? "Validation nécessaire" : ROLE_LABEL[account.role]}
        </span>
        <fieldset className="mt-3 max-h-40 space-y-1 overflow-y-auto rounded-lg border border-slate-200 p-2">
          <legend className="px-1 text-[11px] font-semibold text-slate-600">Fonctions métier (cumulables)</legend>
          {ROLES.map((workspace) => (
            <label key={workspace.key} className="flex items-start gap-2 rounded px-1 py-1 text-xs text-slate-700 hover:bg-slate-50">
              <input
                type="checkbox"
                checked={roleMetiers.includes(workspace.key)}
                onChange={() => setRoleMetiers((current) => current.includes(workspace.key)
                  ? current.filter((item) => item !== workspace.key)
                  : [...current, workspace.key])}
              />
              {workspace.label}
            </label>
          ))}
        </fieldset>
      </td>
      <td className="px-5 py-4">
        <span
          className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
            account.emailConfirmedAt
              ? "bg-emerald-50 text-emerald-700"
              : "bg-amber-50 text-amber-700"
          }`}
        >
          {account.emailConfirmedAt ? "E-mail confirmé" : "Invitation en attente"}
        </span>
      </td>
      <td className="whitespace-nowrap px-5 py-4 text-right">
        <button
          type="button"
          disabled={
            !changed ||
            !nom.trim() ||
            (role !== "admin" && role !== "en_attente" && !roleMetiers.length) ||
            saving
          }
          onClick={() =>
            onSave(account.id, {
              nom: nom.trim(),
              role,
              roleMetiers,
            })
          }
          className="rounded-lg bg-navy px-3 py-2 text-xs font-semibold text-white hover:bg-navy-3 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {saving ? "Enregistrement…" : "Enregistrer"}
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={() => onDelete(account)}
          className="ml-2 rounded-lg px-3 py-2 text-xs font-semibold text-rec hover:bg-red-50 disabled:opacity-40"
        >
          Supprimer
        </button>
      </td>
    </tr>
  );
}

export default function AdminPage() {
  const router = useRouter();
  const appRole = useTeamStore((state) => state.appRole);
  const currentUserName = useTeamStore((state) => state.nomUtilisateur);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [activity, setActivity] = useState<Activity[]>([]);
  const [activityError, setActivityError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<AppRole | "all">("all");
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [nextPage, setNextPage] = useState(2);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [nom, setNom] = useState("");
  const [email, setEmail] = useState("");
  const [newRole, setNewRole] = useState<AppRole>("pointeur");
  const [newRoleMetiers, setNewRoleMetiers] = useState<RoleKey[]>([]);
  const [inviting, setInviting] = useState(false);
  const [accountToDelete, setAccountToDelete] = useState<Account | null>(null);

  const loadAccounts = useCallback(async (page: number, append: boolean) => {
    if (append) setLoadingMore(true);
    else setLoading(true);
    setError(null);
    try {
      const payload = await authenticatedRequest(`/api/admin/users?page=${page}`);
      if (
        !isRecord(payload) ||
        !Array.isArray(payload.accounts) ||
        !payload.accounts.every(isAccount) ||
        typeof payload.hasMore !== "boolean"
      ) {
        throw new Error("La liste des comptes reçue est invalide.");
      }
      setAccounts((current) =>
        append ? [...current, ...(payload.accounts as Account[])] : (payload.accounts as Account[]),
      );
      setHasMore(payload.hasMore);
      setNextPage(page + 1);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Impossible de charger les comptes.");
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, []);

  const loadActivity = useCallback(async () => {
    setActivityError(null);
    try {
      const payload = await authenticatedRequest("/api/admin/activity");
      if (!isRecord(payload) || !Array.isArray(payload.activity) || !payload.activity.every(isActivity)) {
        throw new Error("Le journal d’activité reçu est invalide.");
      }
      setActivity(payload.activity as Activity[]);
    } catch (loadError) {
      setActivityError(
        loadError instanceof Error
          ? loadError.message
          : "Impossible de charger le journal d’activité.",
      );
    }
  }, []);

  useEffect(() => {
    if (appRole === "admin") {
      void loadAccounts(1, false);
      void loadActivity();
    } else {
      router.replace("/equipes");
    }
  }, [appRole, loadAccounts, loadActivity, router]);

  const saveAccount = async (
    id: string,
    changes: { nom: string; role: AppRole; roleMetiers: RoleKey[] },
  ) => {
    setSavingId(id);
    setError(null);
    setNotice(null);
    try {
      const payload = await authenticatedRequest(`/api/admin/users/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: JSON.stringify(changes),
      });
      if (!isRecord(payload) || !isRecord(payload.account)) {
        throw new Error("Le serveur n’a pas confirmé la modification.");
      }
      setAccounts((current) =>
        current.map((account) =>
          account.id === id
            ? {
                ...account,
                nom: changes.nom,
                role: changes.role,
                roleMetier: changes.roleMetiers[0] ?? null,
                roleMetiers: changes.roleMetiers,
              }
            : account,
        ),
      );
      setNotice("Le compte a été mis à jour.");
      void loadActivity();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Impossible de modifier ce compte.");
    } finally {
      setSavingId(null);
    }
  };

  const deleteAccount = async (account: Account) => {
    setSavingId(account.id);
    setError(null);
    setNotice(null);
    try {
      await authenticatedRequest(`/api/admin/users/${encodeURIComponent(account.id)}`, {
        method: "DELETE",
      });
      setAccounts((current) => current.filter((entry) => entry.id !== account.id));
      setNotice(`Le compte ${account.email} a été supprimé.`);
      void loadActivity();
      return true;
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Impossible de supprimer ce compte.");
      return false;
    } finally {
          setSavingId(null);
    }
  };

  const inviteAccount = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setInviting(true);
    setError(null);
    setNotice(null);
    try {
      const payload = await authenticatedRequest("/api/admin/users", {
        method: "POST",
        body: JSON.stringify({
          nom,
          email,
          role: newRole,
          roleMetiers: newRoleMetiers,
        }),
      });
      const account = isRecord(payload) ? payload.account : null;
      if (!isAccount(account)) {
        throw new Error("Le serveur n’a pas confirmé l’invitation.");
      }
      setAccounts((current) => [account, ...current]);
      setNom("");
      setEmail("");
      setNewRole("pointeur");
       setNewRoleMetiers([]);
      setNotice(`Une invitation a été envoyée à ${account.email}.`);
      void loadActivity();
    } catch (inviteError) {
      setError(inviteError instanceof Error ? inviteError.message : "Impossible d’inviter ce compte.");
    } finally {
      setInviting(false);
    }
  };

  const query = search.trim().toLowerCase();
  const filteredAccounts = accounts.filter(
    (account) =>
      (roleFilter === "all" || account.role === roleFilter) &&
      (!query ||
        account.nom.toLowerCase().includes(query) ||
        account.email.toLowerCase().includes(query)),
  );
  const pendingCount = accounts.filter((account) => account.role === "en_attente").length;
  const adminCount = accounts.filter((account) => account.role === "admin").length;
  const activityRoleLabel = (roleKey: string) =>
    roleKey === "administration"
      ? "Administration"
      : ROLES.find((role) => role.key === roleKey)?.label ?? roleKey;

  if (appRole !== "admin") return null;

  return (
    <>
      <PageHeader
        eyebrow="Administration générale"
        title="Gestion des accès"
        description={`Comptes utilisateurs et autorisations · ${currentUserName}`}
      />

      <div className="space-y-7 p-5 sm:p-8">
        <section className="grid gap-4 sm:grid-cols-3" aria-label="Résumé des comptes">
          <KpiCard label="Comptes chargés" value={accounts.length} hint="Comptes de la plateforme" />
          <KpiCard
            label="À valider"
            value={pendingCount}
            hint="Accès en attente d’attribution"
            tone={pendingCount ? "alerte" : "live"}
          />
          <KpiCard label="Administrateurs" value={adminCount} hint="Comptes avec accès complet" />
        </section>

        {(error || notice) && (
          <div
            role={error ? "alert" : "status"}
            className={`rounded-xl border px-4 py-3 text-sm ${
              error
                ? "border-red-200 bg-red-50 text-red-800"
                : "border-emerald-200 bg-emerald-50 text-emerald-800"
            }`}
          >
            {error || notice}
          </div>
        )}

        <section className="rounded-card border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="mb-5">
            <h2 className="text-lg font-bold text-navy">Inviter un utilisateur</h2>
            <Link href="/collaborateurs?tab=accounts" className="mt-2 inline-block font-semibold text-blue-700 underline">Créer un compte avec mot de passe ou réinitialiser un accès →</Link>
            <p className="mt-1 text-sm text-slate-500">
              Un e-mail d’invitation sera envoyé pour définir son accès.
            </p>
          </div>
          <form onSubmit={inviteAccount} className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
            <label className="space-y-1.5 text-sm font-medium text-slate-700">
              Nom complet
              <input
                required
                maxLength={120}
                value={nom}
                onChange={(event) => setNom(event.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal focus:border-accent focus:outline-none"
                placeholder="Nom et prénom"
              />
            </label>
            <label className="space-y-1.5 text-sm font-medium text-slate-700">
              Adresse e-mail
              <input
                type="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal focus:border-accent focus:outline-none"
                placeholder="nom@tvplusafrique.ga"
              />
            </label>
            <label className="space-y-1.5 text-sm font-medium text-slate-700">
              Niveau d’accès
              <select
                value={newRole}
                onChange={(event) => {
                  const role = isAppRole(event.target.value) ? event.target.value : "en_attente";
                   setNewRole(role);
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-normal focus:border-accent focus:outline-none"
              >
                {ROLE_OPTIONS.map((role) => (
                  <option key={role} value={role}>
                    {ROLE_LABEL[role]}
                  </option>
                ))}
              </select>
            </label>
            <fieldset className="max-h-48 space-y-1 overflow-y-auto rounded-lg border border-slate-200 p-2 text-sm">
              <legend className="px-1 text-xs font-semibold text-slate-700">Fonctions métier (cumulables)</legend>
              {ROLES.map((workspace) => (
                <label key={workspace.key} className="flex items-start gap-2 rounded px-1 py-1 text-xs text-slate-700 hover:bg-slate-50">
                  <input
                    type="checkbox"
                    checked={newRoleMetiers.includes(workspace.key)}
                    onChange={() => setNewRoleMetiers((current) => current.includes(workspace.key)
                      ? current.filter((item) => item !== workspace.key)
                      : [...current, workspace.key])}
                  />
                  {workspace.label}
                </label>
              ))}
            </fieldset>
            <div className="flex items-end">
              <button
                type="submit"
                disabled={inviting || (newRole !== "admin" && newRole !== "en_attente" && !newRoleMetiers.length)}
                className="w-full rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-white hover:bg-navy-3 disabled:cursor-wait disabled:opacity-60"
              >
                {inviting ? "Envoi de l’invitation…" : "Envoyer l’invitation"}
              </button>
            </div>
          </form>
        </section>

        <section className="overflow-hidden rounded-card border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col gap-3 border-b border-slate-200 p-5 sm:flex-row">
            <input
              aria-label="Rechercher un compte"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Rechercher un nom ou un e-mail…"
              className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-accent focus:outline-none"
            />
            <select
              aria-label="Filtrer par rôle"
              value={roleFilter}
              onChange={(event) => setRoleFilter(event.target.value as AppRole | "all")}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="all">Tous les rôles</option>
              {ROLE_OPTIONS.map((role) => (
                <option key={role} value={role}>
                  {ROLE_LABEL[role]}
                </option>
              ))}
            </select>
          </div>

          {loading ? (
            <div className="px-6 py-12 text-center text-sm text-slate-500">Chargement des comptes…</div>
          ) : accounts.length === 0 ? (
            <div className="px-6 py-12 text-center text-sm text-slate-500">
              Aucun compte utilisateur.
            </div>
          ) : filteredAccounts.length === 0 ? (
            <div className="px-6 py-12 text-center text-sm text-slate-500">
              Aucun compte ne correspond à ces critères.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Nom</th>
                    <th className="px-5 py-3 font-semibold">Compte</th>
                    <th className="px-5 py-3 font-semibold">Rôle</th>
                    <th className="px-5 py-3 font-semibold">Vérification</th>
                    <th className="px-5 py-3 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredAccounts.map((account) => (
          <AccountRow
                      key={account.id}
                      account={account}
                      saving={savingId === account.id}
                      onSave={saveAccount}
                      onDelete={setAccountToDelete}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {hasMore && (
            <div className="border-t border-slate-100 p-4 text-center">
              <button
                type="button"
                disabled={loadingMore}
                onClick={() => void loadAccounts(nextPage, true)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-navy hover:bg-slate-50 disabled:opacity-50"
              >
                {loadingMore ? "Chargement…" : "Charger plus de comptes"}
              </button>
            </div>
          )}
        </section>

        <p className="text-xs leading-5 text-slate-500">
          Les comptes administrateurs ne peuvent pas se retirer eux-mêmes leurs droits ni se
          supprimer. Le dernier administrateur ne peut pas être supprimé ou rétrogradé.
        </p>

        <section className="overflow-hidden rounded-card border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 px-5 py-4 sm:px-6">
            <h2 className="font-bold text-navy">Journal d’activité</h2>
            <p className="mt-1 text-sm text-slate-500">
              Dernières opérations sur les comptes et les espaces métier
            </p>
          </div>
          {activityError && (
            <p role="alert" className="border-b border-red-100 bg-red-50 px-5 py-3 text-sm text-red-700 sm:px-6">
              Journal indisponible : {activityError}
            </p>
          )}
          {activity.length === 0 ? (
            <div className="px-6 py-8 text-center text-sm text-slate-500">
              Aucune activité enregistrée.
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {activity.map((entry) => (
                <li
                  key={entry.id}
                  className="flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6"
                >
                  <div>
                    <div className="font-medium text-navy">{entry.summary}</div>
                    <div className="mt-1 text-xs text-slate-500">
                      {activityRoleLabel(entry.role_key)} · {entry.actor_name}
                    </div>
                  </div>
                  <time className="shrink-0 text-xs text-slate-500">
                    {new Intl.DateTimeFormat("fr-FR", {
                      dateStyle: "medium",
                      timeStyle: "short",
                    }).format(new Date(entry.created_at))}
                  </time>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      <ConfirmDialog
        open={!!accountToDelete}
        title="Supprimer ce compte ?"
        description={accountToDelete ? `Le compte ${accountToDelete.email} sera supprimé définitivement. Cette action ne peut pas être annulée.` : "Cette action est définitive."}
        confirmLabel="Supprimer le compte"
        pending={!!accountToDelete && savingId === accountToDelete.id}
        error={error}
        onCancel={() => setAccountToDelete(null)}
        onConfirm={() => {
          if (!accountToDelete) return;
          void deleteAccount(accountToDelete).then((deleted) => {
            if (deleted) setAccountToDelete(null);
          });
        }}
      />
    </>
  );
}
