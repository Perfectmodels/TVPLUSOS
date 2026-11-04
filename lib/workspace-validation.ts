import { isWorkflowStatus, WORKSPACES, type WorkflowStatus } from "@/lib/workspaces";
import type { RoleKey } from "@/lib/types";

export type WorkspaceItemChanges = {
  type?: string;
  title?: string;
  description?: string;
  status?: WorkflowStatus;
  due_at?: string | null;
  details?: Record<string, string>;
  assigned_to?: string | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function parseWorkspaceItemChanges(
  input: unknown,
  roleKey: RoleKey,
  requireAll: boolean,
): { changes?: WorkspaceItemChanges; error?: string } {
  if (!isRecord(input)) return { error: "Le contenu de la requête est invalide." };

  const allowedKeys = new Set([
    "type",
    "title",
    "description",
    "status",
    "dueAt",
    "details",
    "assignedTo",
  ]);
  if (Object.keys(input).some((key) => !allowedKeys.has(key))) {
    return { error: "La requête contient des champs non autorisés." };
  }

  const changes: WorkspaceItemChanges = {};
  const workspace = WORKSPACES[roleKey];

  if (input.type !== undefined) {
    if (
      typeof input.type !== "string" ||
      !workspace.types.some((type) => type.value === input.type)
    ) {
      return { error: "Le type de tâche sélectionné est invalide." };
    }
    changes.type = input.type;
  } else if (requireAll) {
    return { error: "Le type de tâche est obligatoire." };
  }

  if (input.title !== undefined) {
    if (typeof input.title !== "string" || !input.title.trim() || input.title.trim().length > 160) {
      return { error: "Le titre est obligatoire et ne doit pas dépasser 160 caractères." };
    }
    changes.title = input.title.trim();
  } else if (requireAll) {
    return { error: "Le titre est obligatoire." };
  }

  if (input.description !== undefined) {
    if (typeof input.description !== "string" || input.description.length > 2000) {
      return { error: "La description ne doit pas dépasser 2 000 caractères." };
    }
    changes.description = input.description.trim();
  } else if (requireAll) {
    changes.description = "";
  }

  if (input.status !== undefined) {
    if (!isWorkflowStatus(input.status)) {
      return { error: "Le statut sélectionné est invalide." };
    }
    changes.status = input.status;
  } else if (requireAll) {
    changes.status = "a_faire";
  }

  if (input.dueAt !== undefined) {
    if (input.dueAt === null) {
      changes.due_at = null;
    } else if (
      typeof input.dueAt !== "string" ||
      !/^\d{4}-\d{2}-\d{2}T/.test(input.dueAt) ||
      !Number.isFinite(Date.parse(input.dueAt))
    ) {
      return { error: "La date d’échéance est invalide." };
    } else {
      changes.due_at = input.dueAt;
    }
  } else if (requireAll) {
    changes.due_at = null;
  }

  if (input.details !== undefined) {
    if (!isRecord(input.details)) return { error: "Les détails de la tâche sont invalides." };
    const allowedFields = new Set(workspace.fields.map((field) => field.key));
    if (Object.keys(input.details).some((key) => !allowedFields.has(key))) {
      return { error: "Les détails contiennent un champ non autorisé pour cet espace." };
    }
    const details: Record<string, string> = {};
    for (const [key, value] of Object.entries(input.details)) {
      if (typeof value !== "string" || value.length > 500) {
        return { error: "Chaque détail doit être un texte de 500 caractères maximum." };
      }
      if (value.trim()) details[key] = value.trim();
    }
    changes.details = details;
  } else if (requireAll) {
    changes.details = {};
  }

  if (input.assignedTo !== undefined) {
    if (
      input.assignedTo !== null &&
      (typeof input.assignedTo !== "string" ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
          input.assignedTo,
        ))
    ) {
      return { error: "Le membre affecté est invalide." };
    }
    changes.assigned_to = input.assignedTo;
  } else if (requireAll) {
    changes.assigned_to = null;
  }

  return { changes };
}
