import { NextResponse } from "next/server";
import { authorizeWorkspaceItems,isPersonalTaskAccess } from "@/lib/admin-api";
import { isRoleKey } from "@/lib/types";
import { parseWorkspaceItemChanges } from "@/lib/workspace-validation";

async function authorizeItemRequest(request: Request, roleKey: string) {
  if (!isRoleKey(roleKey)) {
    return {
      response: NextResponse.json({ error: "Cet espace métier n’existe pas." }, { status: 404 }),
    };
  }
  const authorization = await authorizeWorkspaceItems(request, roleKey);
  if ("response" in authorization) return { response: authorization.response };
  return { authorization, roleKey };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function parseBody(request: Request) {
  try {
    return { body: await request.json() as unknown };
  } catch {
    return {
      response: NextResponse.json(
        { error: "Le contenu de la requête est invalide." },
        { status: 400 },
      ),
    };
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: { roleKey: string; itemId: string } },
) {
  const access = await authorizeItemRequest(request, params.roleKey);
  if ("response" in access) return access.response;

  const parsedBody = await parseBody(request);
  if ("response" in parsedBody) return parsedBody.response;
  if (!isRecord(parsedBody.body)) {
    return NextResponse.json({ error: "Le contenu de la requête est invalide." }, { status: 400 });
  }

  const parsed = parseWorkspaceItemChanges(parsedBody.body, access.roleKey, false);
  if (!parsed.changes) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }
  if (!Object.keys(parsed.changes).length) {
    return NextResponse.json({ error: "Aucune modification à enregistrer." }, { status: 400 });
  }

  const personal=isPersonalTaskAccess(access.authorization,access.roleKey);
  if(personal&&parsed.changes.assigned_to!==undefined&&parsed.changes.assigned_to!==access.authorization.userId)return NextResponse.json({error:"Vous ne pouvez pas réaffecter cette tâche."},{status:403});
  let assigneeName: string | null | undefined;
  if (parsed.changes.assigned_to === undefined) {
    const { data: current, error: currentError } = await access.authorization.client
      .from("workspace_items")
      .select("assigned_to")
      .eq("id", params.itemId)
      .eq("role_key", access.roleKey)
      .is("archived_at", null)
      .maybeSingle();
    if (currentError) {
      return NextResponse.json({ error: currentError.message }, { status: 500 });
    }
    if (!current) {
      return NextResponse.json({ error: "Cette tâche est introuvable." }, { status: 404 });
    }
    if (current.assigned_to) {
      const { data: currentAssignee, error: currentAssigneeError } =
        await access.authorization.client
          .from("profiles")
          .select("nom")
          .eq("id", current.assigned_to)
          .maybeSingle();
      if (currentAssigneeError) {
        return NextResponse.json({ error: currentAssigneeError.message }, { status: 500 });
      }
      assigneeName = currentAssignee?.nom ?? null;
    } else {
      assigneeName = null;
    }
  }

  if (parsed.changes.assigned_to !== undefined && parsed.changes.assigned_to !== null) {
    const { data: assignee, error } = await access.authorization.client
      .from("profiles")
      .select("id, nom")
      .eq("id", parsed.changes.assigned_to)
      .contains("role_metiers", [access.roleKey])
      .maybeSingle();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (!assignee) {
      return NextResponse.json(
        { error: "La personne affectée ne possède pas le rôle métier de cet espace." },
        { status: 400 },
      );
    }
    assigneeName = assignee.nom;
  } else if (parsed.changes.assigned_to === null) {
    assigneeName = null;
  }

  let mutation=access.authorization.client
    .from("workspace_items")
    .update({
      ...parsed.changes,
      updated_by: access.authorization.userId,
    })
    .eq("id", params.itemId)
    .eq("role_key", access.roleKey)
    .is("archived_at", null);
  if(personal)mutation=mutation.or("assigned_to.eq."+access.authorization.userId+",and(assigned_to.is.null,created_by.eq."+access.authorization.userId+")");
  const {data,error}=await mutation.select(
      "id, role_key, type, title, description, status, due_at, details, assigned_to, created_at, updated_at",
    )
    .maybeSingle();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Cette tâche est introuvable." }, { status: 404 });

  return NextResponse.json({
    item: { ...data, assignee_name: assigneeName ?? null },
  });
}

export async function DELETE(
  request: Request,
  { params }: { params: { roleKey: string; itemId: string } },
) {
  const access = await authorizeItemRequest(request, params.roleKey);
  if ("response" in access) return access.response;

  let mutation=access.authorization.client
    .from("workspace_items")
    .update({
      archived_at: new Date().toISOString(),
      updated_by: access.authorization.userId,
    })
    .eq("id", params.itemId)
    .eq("role_key", access.roleKey)
    .is("archived_at", null);
  if(isPersonalTaskAccess(access.authorization,access.roleKey))mutation=mutation.eq("created_by",access.authorization.userId).or("assigned_to.eq."+access.authorization.userId+",assigned_to.is.null");
  const {data,error}=await mutation.select("id")
    .maybeSingle();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Cette tâche est introuvable." }, { status: 404 });
  return NextResponse.json({ archived: true });
}
