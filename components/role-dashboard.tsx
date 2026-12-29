"use client";
import {Direction} from "./direction";
import {RoleWorkstationHeader} from "./role-workstation-header";
import {ServiceTaskBoard} from "./service-task-board";
import {TEAM_SUPERVISORS,isPersonalWorkspace} from "@/lib/role-catalog";
import css from "./role-workstation.module.css";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { canAccessProductionModule } from "@/lib/production";
import {canOpenRole,roleDashboardTools} from "@/lib/dashboard-navigation";
import {RoleToolPanel} from "@/components/role-tool-panel";
import {RoleAntennaStatus} from "@/components/role-antenna-status";
import {RolePrimaryModule} from "@/components/role-primary-module";
import {AccessDenied} from "@/components/access-denied";
import { useNewsroomRealtime } from "@/lib/use-newsroom-realtime";
import { JriDesk, FieldInbox } from "@/components/jri-desk";
import { RoleOperationalDashboard } from "@/components/role-operational-dashboard";
import { MembersTable } from "@/components/members-table";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { authenticatedRequest } from "@/lib/api-client";
import { presenceOf } from "@/lib/presence";
import type { RoleConfig } from "@/lib/roles";
import { useTeamStore } from "@/lib/store";
import type { RoleKey } from "@/lib/types";
import {
  isWorkflowStatus,
  WORKSPACES,
  WORKFLOW_STATUSES,
  type WorkspaceAssignee,
  type WorkspaceItem,
  type WorkflowStatus,
} from "@/lib/workspaces";

type WorkflowForm = {
  type: string;
  title: string;
  description: string;
  status: WorkflowStatus;
  dueDate: string;
  assignedTo: string;
  details: Record<string, string>;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isWorkflowItem(value: unknown, roleKey: RoleKey): value is WorkspaceItem {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    value.role_key === roleKey &&
    typeof value.type === "string" &&
    typeof value.title === "string" &&
    typeof value.description === "string" &&
    isWorkflowStatus(value.status) &&
    (typeof value.due_at === "string" || value.due_at === null) &&
    isRecord(value.details) &&
    Object.values(value.details).every((detail) => typeof detail === "string") &&
    (typeof value.assigned_to === "string" || value.assigned_to === null) &&
    (typeof value.assignee_name === "string" || value.assignee_name === null) &&
    typeof value.created_at === "string" &&
    typeof value.updated_at === "string"
  );
}

function isAssignee(value: unknown): value is WorkspaceAssignee {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.nom === "string"
  );
}

function emptyForm(roleKey: RoleKey): WorkflowForm {
  const workspace = WORKSPACES[roleKey];
  return {
    type: workspace.types[0].value,
    title: "",
    description: "",
    status: "a_faire",
    dueDate: "",
    assignedTo: "",
    details: Object.fromEntries(workspace.fields.map((field) => [field.key, ""])),
  };
}

const STATUS_STYLE: Record<WorkflowStatus, string> = {
  a_faire: "bg-slate-100 text-slate-700",
  en_cours: "bg-blue-50 text-blue-700",
  bloque: "bg-amber-50 text-amber-800",
  termine: "bg-emerald-50 text-emerald-700",
};

export function RoleDashboard({config}:{config:RoleConfig}){
 const appRole=useTeamStore(s=>s.appRole),roles=useTeamStore(s=>s.roleMetiers),loaded=useTeamStore(s=>s.loaded);
 if(!loaded)return <p role="status" className="p-6">Chargement du tableau de bord…</p>;
 if(!canOpenRole(appRole,roles,config.key))return <AccessDenied/>;
 return <WorkspaceRoleDashboard key={config.key} config={config}/>;
}

function WorkspaceRoleDashboard({ config }: { config: RoleConfig }) {
  const appRole = useTeamStore((state) => state.appRole);
  const roleMetiers = useTeamStore((state) => state.roleMetiers);
  const members = useTeamStore((state) => state.members);
  const pointages = useTeamStore((state) => state.pointages);
  const denied=useTeamStore(state=>state.deniedModules);
  const tools=roleDashboardTools(appRole,roleMetiers,config.key,denied);
  const workspace = WORKSPACES[config.key];
  const secretary=config.key==="secretariat",legal=config.key==="juriste",administrative=secretary||legal;
  const reporter=config.key==="journaliste"||config.key==="correspondant";
  const canTasks=appRole==="admin"||!denied.includes("tasks");
  const personal=isPersonalWorkspace(config.key)&&appRole!=="admin";
  const userId=useTeamStore(s=>s.userId);


  const [items, setItems] = useState<WorkspaceItem[]>([]);
  const [assignees, setAssignees] = useState<WorkspaceAssignee[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [nextOffset, setNextOffset] = useState(50);
  const [saving, setSaving] = useState(false);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<WorkspaceItem | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<WorkspaceItem | null>(null);
  const [form, setForm] = useState<WorkflowForm>(() => emptyForm(config.key));
  const [search, setSearch] = useState("");
  const [typeFilter,setTypeFilter]=useState("all");
  const [refreshKey,setRefreshKey]=useState(0);
  const refreshDashboard=useCallback(()=>setRefreshKey(k=>k+1),[]);
  const [statusFilter, setStatusFilter] = useState<WorkflowStatus | "all" | "open" | "overdue">("all");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const requestId=useRef(0);
  const loadWorkspace = useCallback(async (offset = 0, append = false) => {
    const token=++requestId.current;
    if (append) setLoadingMore(true);
    else setLoading(true);
    setError(null);
    try {
      const payload = await authenticatedRequest(
        `/api/workspaces/${config.key}/items?offset=${offset}&status=${encodeURIComponent(statusFilter)}&type=${encodeURIComponent(typeFilter)}`,
      );
      if (
        !isRecord(payload) ||
        !Array.isArray(payload.items) ||
        !payload.items.every((item) => isWorkflowItem(item, config.key)) ||
        !Array.isArray(payload.assignees) ||
        !payload.assignees.every(isAssignee) ||
        typeof payload.hasMore !== "boolean"
      ) {
        throw new Error("Les données de cet espace métier sont invalides.");
      }
      if(token!==requestId.current)return;
      const pageItems = payload.items as WorkspaceItem[];
      setItems((current) => (append ? [...current, ...pageItems] : pageItems));
      setAssignees(payload.assignees as WorkspaceAssignee[]);
      setHasMore(payload.hasMore);
      setNextOffset(offset + pageItems.length);
    } catch (loadError) {
      if(token!==requestId.current)return;
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Impossible de charger cet espace métier.",
      );
    } finally {
      if(token===requestId.current){setLoadingMore(false);setLoading(false);}
    }
  }, [config.key,statusFilter,typeFilter]);

  useNewsroomRealtime(() => { void loadWorkspace(0, false); }, ["workspace_items"]);

  useEffect(() => {
    if (canTasks&&(appRole === "admin" || roleMetiers.includes(config.key))) {
      void loadWorkspace(0, false);
    }
  }, [appRole, config.key, loadWorkspace, roleMetiers,canTasks]);

  const team = members.filter((member) => (member.fonctionsMetier??[member.role]).includes(config.key));
  const activeTeam = team.filter((member) => member.statut === "actif");
  const presentCount = activeTeam.filter(
    (member) => presenceOf(member, pointages[member.id]) === "present",
  ).length;
  const filteredItems = useMemo(() => {
    const query = search.trim().toLowerCase();
    return items.filter(
      (item) =>
        (statusFilter === "all" || item.status === statusFilter || (statusFilter==="open"&&item.status!=="termine") || (statusFilter==="overdue"&&item.status!=="termine"&&!!item.due_at&&Date.parse(item.due_at)<Date.now())) && (typeFilter==="all"||item.type===typeFilter) &&
        (!query ||
          item.title.toLowerCase().includes(query) ||
          item.description.toLowerCase().includes(query) ||
          Object.values(item.details).some(value=>value.toLowerCase().includes(query)) ||
          item.assignee_name?.toLowerCase().includes(query) ||
          workspace.types
            .find((type) => type.value === item.type)
            ?.label.toLowerCase()
            .includes(query)),
    );
  }, [items, search, statusFilter, typeFilter, workspace.types]);

  const meeting=secretary&&["rendez_vous","reservation"].includes(form.type);
  const priorities=items.filter(item=>item.status!=="termine").sort((a,b)=> (a.due_at?Date.parse(a.due_at):Infinity)-(b.due_at?Date.parse(b.due_at):Infinity)).slice(0,administrative?6:3);
  useEffect(()=>{if(isFormOpen)document.getElementById("desk-task-editor")?.scrollIntoView({block:"start"})},[isFormOpen,editingItem]);
  const openCreateForm = () => {
    setEditingItem(null);
    setForm({...emptyForm(config.key),assignedTo:personal?userId??"":""});
    setError(null);
    setNotice(null);
    setIsFormOpen(true);
  };

  const openEditForm = (item: WorkspaceItem) => {
    setEditingItem(item);
    setForm({
      type: item.type,
      title: item.title,
      description: item.description,
      status: item.status,
      dueDate: item.due_at ? administrative ? new Date(item.due_at).toLocaleDateString("en-CA",{timeZone:"Africa/Libreville"}) : item.due_at.slice(0,10) : "",
      assignedTo: personal?userId??"":item.assigned_to ?? "",
      details: Object.fromEntries(
        workspace.fields.map((field) => [field.key, item.details[field.key] ?? ""]),
      ),
    });
    setError(null);
    setNotice(null);
    setIsFormOpen(true);
  };

  const saveItem = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    const payload = {
      type: form.type,
      title: form.title,
      description: form.description,
      status: form.status,
      dueAt: form.dueDate ? administrative
        ? new Date(form.dueDate+"T"+(meeting&&form.details.heure?form.details.heure+":00":"23:59:59")+"+01:00").toISOString()
        : `${form.dueDate}T12:00:00.000Z` : null,
      assignedTo: form.assignedTo || null,
      details: secretary&&!meeting?{...form.details,heure:""}:form.details,
    };

    try {
      const response = await authenticatedRequest(
        editingItem
          ? `/api/workspaces/${config.key}/items/${encodeURIComponent(editingItem.id)}`
          : `/api/workspaces/${config.key}/items`,
        {
          method: editingItem ? "PATCH" : "POST",
          body: JSON.stringify(payload),
        },
      );
      if (
        !isRecord(response) ||
        !isWorkflowItem(response.item, config.key)
      ) {
        throw new Error("Le serveur n’a pas confirmé l’enregistrement.");
      }
      setItems((current) =>
        editingItem
          ? current.map((item) => (item.id === editingItem.id ? response.item as WorkspaceItem : item))
          : [response.item as WorkspaceItem, ...current],
      );
      setNotice(editingItem ? "La tâche a été mise à jour." : "La tâche a été créée.");
      setIsFormOpen(false);
      setRefreshKey(k=>k+1);
      void loadWorkspace(0,false);
    } catch (saveError) {
      setError(
        saveError instanceof Error ? saveError.message : "Impossible d’enregistrer cette tâche.",
      );
    } finally {
      setSaving(false);
    }
  };

  const archiveItem = async (item: WorkspaceItem) => {
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await authenticatedRequest(
        `/api/workspaces/${config.key}/items/${encodeURIComponent(item.id)}`,
        { method: "DELETE" },
      );
      setItems((current) => current.filter((entry) => entry.id !== item.id));
      setNotice("La tâche a été archivée.");
      setArchiveTarget(null);
      setRefreshKey(k=>k+1);
      void loadWorkspace(0,false);
    } catch (archiveError) {
      setError(
        archiveError instanceof Error ? archiveError.message : "Impossible d’archiver cette tâche.",
      );
    } finally {
      setSaving(false);
    }
  };

  if (!canOpenRole(appRole,roleMetiers,config.key)) return <AccessDenied/>;

  return (
    <div className="role-desk px-3 py-4 sm:px-6">
      <RoleWorkstationHeader role={config.key} tools={tools} onCreate={canTasks?openCreateForm:undefined}/>
      <div className="space-y-4 py-4">
        {!administrative&&<RoleAntennaStatus role={config.key} allowedPaths={tools.map(t=>t.href)}/>}
        <section className={css.primary} aria-label="Outil principal de la fonction">
          {reporter?canAccessProductionModule("pointeur",[config.key],"newsroom",denied)?<JriDesk key={config.key} role={config.key as "journaliste"|"correspondant"}/>:<AccessDenied/>:
          <RolePrimaryModule role={config.key} tools={tools} onRefresh={refreshDashboard}/>}
        </section>
        {["directeur_information","president_directeur_general"].includes(config.key)&&!denied.some(m=>["overview","timeline","writing","guests","presenter"].includes(m))&&<Direction links={tools}/>}
        <RoleOperationalDashboard role={config.key} refreshKey={refreshKey} allowedPaths={tools.map(t=>t.href)} onFilter={(type,status)=>{setTypeFilter(type);setStatusFilter(status);setSearch("");document.getElementById("role-work-list")?.scrollIntoView({block:"start",behavior:"smooth"});}}/>
        {!administrative&&<details className="rounded-xl border bg-white p-4"><summary className="cursor-pointer font-semibold text-navy">Autres outils de mon poste</summary><RoleToolPanel role={config.key} tools={tools}/></details>}
        {TEAM_SUPERVISORS.some(r=>r===config.key)&&canTasks&&<ServiceTaskBoard role={config.key}/>}
        {["directeur_information","redacteur_en_chef","chef_edition"].includes(config.key)&&canAccessProductionModule("pointeur",[config.key],"newsroom",denied)&&<FieldInbox/>}
        {canTasks&&<>
        <div className={administrative?"desk-priorities":"grid items-start gap-5"}>
          <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-bold text-navy">{secretary?"Agenda et courriers à traiter":legal?"Prochaines échéances juridiques":config.dashboard.focusTitle}</h2>
            <button disabled={loading||loadingMore} onClick={()=>void loadWorkspace(0,false)} className="rounded-lg border px-3 py-2 text-sm font-semibold text-blue-800">Actualiser</button></div>
            <p className="my-3 text-sm text-slate-600">{workspace.collectionLabel} · {presentCount} sur {activeTeam.length} en poste</p>
            {loading?<p role="status">Chargement…</p>:priorities.length?priorities.map(item=><button type="button" key={item.id} onClick={()=>openEditForm(item)} className="flex w-full flex-wrap items-center justify-between gap-2 border-t py-3 text-left text-sm hover:bg-slate-50">
            <span><strong className="break-anywhere">{item.title}</strong>
            {administrative&&<span className="block text-xs text-slate-600">{[workspace.types.find(t=>t.value===item.type)?.label,item.status==="bloque"?"Bloqué":"",item.details.reference,item.details.partie,item.details.contact,item.details.lieu,item.assignee_name||"Non attribué"].filter(Boolean).join(" · ")}</span>}</span>
            <span className={item.due_at&&Date.parse(item.due_at)<Date.now()?"text-red-700":"text-slate-600"}>{item.due_at?new Date(item.due_at).toLocaleDateString("fr-FR",{day:"numeric",month:"short",year:"numeric",timeZone:"Africa/Libreville"}):"Sans échéance"} {secretary&&item.details.heure}</span></button>):<p>{error?"Données indisponibles.":"Aucune tâche ouverte dans la liste chargée."}</p>}
            {hasMore&&<p className="mt-3 text-xs">Priorités affichées parmi les {items.length} tâches chargées. Les compteurs métier sont calculés sur toutes les tâches.</p>}
          </section>

        </div>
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

        {isFormOpen && (
          <section id="desk-task-editor" className="rounded-card border border-blue-100 bg-white p-5 shadow-sm sm:p-6">
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-navy">
                  {administrative?(editingItem?"Modifier":"Enregistrer")+" · "+workspace.types.find(t=>t.value===form.type)?.label:editingItem ? "Modifier la tâche" : "Créer une tâche"}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Les champs sont enregistrés dans l’espace {config.label}.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100"
              >
                Fermer
              </button>
            </div>

            <form onSubmit={saveItem} className="grid gap-4 md:grid-cols-2">
              <label className="space-y-1.5 text-sm font-medium text-slate-700">
                Type
                <select
                  required
                  value={form.type}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, type: event.target.value }))
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-normal"
                >
                  {workspace.types.map((type) => (
                    <option key={type.value} value={type.value}>
                      {type.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1.5 text-sm font-medium text-slate-700">
                Statut
                <select
                  value={form.status}
                  onChange={(event) => {
                    const status = event.target.value;
                    if (isWorkflowStatus(status)) {
                      setForm((current) => ({ ...current, status }));
                    }
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-normal"
                >
                  {WORKFLOW_STATUSES.map((status) => (
                    <option key={status.value} value={status.value}>
                      {status.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1.5 text-sm font-medium text-slate-700 md:col-span-2">
                Titre
                <input
                  required
                  maxLength={160}
                  value={form.title}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, title: event.target.value }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal"
                  placeholder="Résumez l’action à suivre"
                />
              </label>
              <label className="space-y-1.5 text-sm font-medium text-slate-700 md:col-span-2">
                Description
                <textarea
                  rows={3}
                  maxLength={2000}
                  value={form.description}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, description: event.target.value }))
                  }
                  className="w-full resize-y rounded-lg border border-slate-300 px-3 py-2.5 font-normal"
                  placeholder="Contexte, consignes et résultat attendu"
                />
              </label>

              {workspace.fields.filter(field=>field.key!=="heure"||meeting).map((field) => (
                <label key={field.key} className="space-y-1.5 text-sm font-medium text-slate-700">
                  {field.label}
                  <input
                    type={field.key==="heure"?"time":"text"}
                    required={meeting&&field.key==="heure"}
                    maxLength={500}
                    value={form.details[field.key] ?? ""}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        details: { ...current.details, [field.key]: event.target.value },
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal"
                    placeholder={field.placeholder}
                  />
                </label>
              ))}

              <label className="space-y-1.5 text-sm font-medium text-slate-700">
                {meeting?"Date du rendez-vous ou de la réservation":"Échéance"}
                <input required={meeting}
                  type="date"
                  value={form.dueDate}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, dueDate: event.target.value }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal"
                />
              </label>
              <label className="space-y-1.5 text-sm font-medium text-slate-700">
                Affecter à
                <select
                  value={form.assignedTo}
                  disabled={personal}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, assignedTo: event.target.value }))
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-normal"
                >
                  <option value="">Aucune personne affectée</option>
                  {assignees.map((assignee) => (
                    <option key={assignee.id} value={assignee.id}>
                      {assignee.nom}
                    </option>
                  ))}
                </select>
              </label>
              <div className="flex flex-wrap justify-end gap-3 md:col-span-2">
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-accent px-5 py-2.5 text-sm font-semibold text-white hover:bg-navy-3 disabled:opacity-50"
                >
                  {saving
                    ? "Enregistrement…"
                    : editingItem
                      ? "Enregistrer les modifications"
                      : "Créer la tâche"}
                </button>
              </div>
            </form>
          </section>
        )}

        <section id="role-work-list" className="scroll-mt-24 overflow-hidden rounded-card border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col flex-wrap gap-2 border-b border-slate-200 p-4 lg:flex-row lg:items-center">
            <div className="basis-full">
              <h2 className="font-bold text-navy">{workspace.collectionLabel}</h2>
              <p className="mt-1 text-sm text-slate-500">
                {filteredItems.length} résultat(s) sur {items.length} éléments chargés
              </p>
            </div>
            <input
              aria-label="Rechercher une tâche"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={legal?"Référence, partie, responsable…":secretary?"Contact, salle, objet…":"Rechercher…"}
              className="min-w-0 rounded-lg border border-slate-300 px-3 py-2 text-sm lg:w-64"
            />
            {(search||typeFilter!=="all"||statusFilter!=="all")&&<button type="button" className="text-blue-700" onClick={()=>{setSearch("");setTypeFilter("all");setStatusFilter("all")}}>Effacer les filtres</button>}
            <select aria-label="Filtrer par type de tâche" value={typeFilter} onChange={e=>setTypeFilter(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"><option value="all">Tous les types</option>{workspace.types.map(t=><option value={t.value} key={t.value}>{t.label}</option>)}</select>
            <select
              aria-label="Filtrer les tâches par statut"
              value={statusFilter}
              onChange={(event) => {
                const status = event.target.value;
                setStatusFilter(status==="overdue"||status==="open"||isWorkflowStatus(status) ? status : "all");
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="all">Tous les statuts</option>
              <option value="open">Tâches ouvertes</option>
              <option value="overdue">En retard</option>
              {WORKFLOW_STATUSES.map((status) => (
                <option key={status.value} value={status.value}>
                  {status.label}
                </option>
              ))}
            </select>
          </div>

          {loading ? (
            <div className="px-4 py-6 text-center text-sm text-slate-500">
              Chargement de l’espace métier…
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="px-4 py-6 text-center">
              <div className="font-semibold text-navy">
                {items.length ? "Aucune tâche ne correspond à ces filtres." : "Aucune tâche pour le moment."}
              </div>
              {!items.length && (
                <p className="mt-2 text-sm text-slate-500">
                  Créez une tâche pour commencer à organiser votre activité.
                </p>
              )}
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {filteredItems.map((item) => {
                const typeLabel =
                  workspace.types.find((type) => type.value === item.type)?.label ?? item.type;
                const statusLabel =
                  WORKFLOW_STATUSES.find((status) => status.value === item.status)?.label ??
                  item.status;
                return (
                  <li key={item.id} className="p-5 sm:px-6">
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700">
                            {typeLabel}
                          </span>
                          <span
                            className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${STATUS_STYLE[item.status]}`}
                          >
                            {statusLabel}
                          </span>
                          {item.due_at && (
                            <span
                              className={`text-xs ${
                                item.status !== "termine" &&
                                new Date(item.due_at).getTime() < Date.now()
                                  ? "font-semibold text-rec"
                                  : "text-slate-500"
                              }`}
                            >
                              Échéance{" "}
                              {new Intl.DateTimeFormat("fr-FR", {
                                dateStyle: "medium",
                                timeZone: administrative?"Africa/Libreville":"UTC",
                              }).format(new Date(item.due_at))}
                            </span>
                          )}
                        </div>
                        <h3 className="mt-2 text-base font-bold text-navy">{item.title}</h3>
                        {item.description && (
                          <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-600">
                            {item.description}
                          </p>
                        )}
                        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-500">
                          {workspace.fields.map((field) => {
                            const value = item.details[field.key];
                            return value ? (
                              <span key={field.key}>
                                <span className="font-semibold text-slate-700">{field.label} :</span>{" "}
                                {value}
                              </span>
                            ) : null;
                          })}
                          <span>
                            <span className="font-semibold text-slate-700">Affecté à :</span>{" "}
                            {item.assignee_name ?? "Personne"}
                          </span>
                        </div>
                      </div>
                      <div className="flex shrink-0 gap-2">
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => openEditForm(item)}
                          className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-navy hover:bg-slate-50 disabled:opacity-50"
                        >
                          Modifier
                        </button>
                        {!personal&&<button
                          type="button"
                          disabled={saving}
                           onClick={() => { setError(null); setArchiveTarget(item); }}
                          className="rounded-lg px-3 py-2 text-xs font-semibold text-rec hover:bg-red-50 disabled:opacity-50"
                        >
                          Archiver
                        </button>}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          {hasMore && (
            <div className="border-t border-slate-100 p-4 text-center">
              <button
                type="button"
                disabled={loadingMore}
                onClick={() => void loadWorkspace(nextOffset, true)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-navy hover:bg-slate-50 disabled:opacity-50"
              >
                {loadingMore ? "Chargement…" : "Charger plus de tâches"}
              </button>
            </div>
          )}
        </section>

        </>}
        {!canTasks&&<p className="rounded-lg border bg-slate-50 p-3">Le registre des tâches est restreint pour ce compte.</p>}
        {administrative&&<>

          <details className="rounded-lg border bg-white p-3"><summary className="cursor-pointer text-sm font-semibold text-navy">Outils et raccourcis</summary><RoleToolPanel role={config.key} tools={tools}/></details>

        </>}
        {!personal&&<section className="overflow-hidden rounded-card border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 px-5 py-4 sm:px-6">
            <h2 className="font-bold text-navy">Membres de l’équipe</h2>
            <p className="mt-1 text-sm text-slate-500">
              {presentCount} présent{presentCount > 1 ? "s" : ""} sur {activeTeam.length} membres actifs
            </p>
          </div>
          <MembersTable members={team} showPresence />
        </section>}
      </div>
      <ConfirmDialog
        open={!!archiveTarget}
        title="Archiver cette tâche ?"
        description={archiveTarget ? `« ${archiveTarget.title} » sera retirée de la liste active; son historique sera conservé.` : "L’historique de la tâche sera conservé."}
        confirmLabel="Archiver la tâche"
        pending={saving}
        error={error}
        onCancel={() => setArchiveTarget(null)}
        onConfirm={() => { if (archiveTarget) void archiveItem(archiveTarget); }}
      />
    </div>
  );
}

