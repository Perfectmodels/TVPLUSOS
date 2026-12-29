import { NextResponse } from "next/server";
import { authorizeWorkspaceItems,isPersonalTaskAccess } from "@/lib/admin-api";
import { WORKSPACES, isWorkflowStatus } from "@/lib/workspaces";
import { isRoleKey } from "@/lib/types";
import { parseWorkspaceItemChanges } from "@/lib/workspace-validation";

type AssigneeRow = {
  id: string;
  nom: string;
};

async function getWorkspaceRole(roleKey: string, request: Request) {
  if (!isRoleKey(roleKey)) {
    return {
      response: NextResponse.json({ error: "Cet espace métier n’existe pas." }, { status: 404 }),
    };
  }
  const authorization = await authorizeWorkspaceItems(request, roleKey);
  if ("response" in authorization) return { response: authorization.response };
  return { authorization, roleKey };
}

export async function GET(
  request: Request,
  { params }: { params: { roleKey: string } },
) {
  const access = await getWorkspaceRole(params.roleKey, request);
  if ("response" in access) return access.response;

  const requestedOffset = Number(new URL(request.url).searchParams.get("offset") ?? "0");
  const offset =
    Number.isInteger(requestedOffset) && requestedOffset >= 0 ? requestedOffset : 0;
  const pageSize = 50;
  const personal=isPersonalTaskAccess(access.authorization,access.roleKey);
  let itemsQuery=access.authorization.client
      .from("workspace_items")
      .select(
        "id, role_key, type, title, description, status, due_at, details, assigned_to, created_at, updated_at",
      )
      .eq("role_key", access.roleKey)
      .is("archived_at", null)
      .order("created_at", { ascending: false })
      .range(offset, offset + pageSize - 1);
  const paramsFilter=new URL(request.url).searchParams;
  const status=paramsFilter.get("status"), type=paramsFilter.get("type");
  if(status==="open"||status==="overdue"){
    itemsQuery=itemsQuery.neq("status","termine");
    if(status==="overdue")itemsQuery=itemsQuery.lt("due_at",new Date().toISOString());
  }else if(status&&isWorkflowStatus(status))itemsQuery=itemsQuery.eq("status",status);
  if(type&&type!=="all"&&WORKSPACES[access.roleKey].types.some(t=>t.value===type))itemsQuery=itemsQuery.eq("type",type);
  if(personal)itemsQuery=itemsQuery.or("assigned_to.eq."+access.authorization.userId+",and(assigned_to.is.null,created_by.eq."+access.authorization.userId+")");
  let assigneesQuery=access.authorization.client
      .from("profiles")
      .select("id, nom")
      .contains("role_metiers", [access.roleKey])
      .neq("role","en_attente").order("nom");
  if(personal)assigneesQuery=assigneesQuery.eq("id",access.authorization.userId);
  const [itemsResult,assigneesResult]=await Promise.all([itemsQuery,assigneesQuery]);

  if (itemsResult.error) {
    return NextResponse.json({ error: itemsResult.error.message }, { status: 500 });
  }
  if (assigneesResult.error) {
    return NextResponse.json({ error: assigneesResult.error.message }, { status: 500 });
  }

  const assignees = (assigneesResult.data ?? []) as AssigneeRow[];
  const namesById = new Map(assignees.map((assignee) => [assignee.id, assignee.nom]));
  const items = (itemsResult.data ?? []).map((item) => ({
    ...item,
    assignee_name: item.assigned_to ? namesById.get(item.assigned_to) ?? null : null,
  }));

  return NextResponse.json({
    items,
    assignees,
    hasMore: items.length === pageSize,
    workspace: WORKSPACES[access.roleKey],
  });
}

export async function POST(
  request: Request,
  { params }: { params: { roleKey: string } },
) {
  const access = await getWorkspaceRole(params.roleKey, request);
  if ("response" in access) return access.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Le contenu de la requête est invalide." }, { status: 400 });
  }

  const parsed = parseWorkspaceItemChanges(body, access.roleKey, true);
  if (!parsed.changes) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  if(isPersonalTaskAccess(access.authorization,access.roleKey)){
    if(parsed.changes.assigned_to&&parsed.changes.assigned_to!==access.authorization.userId)return NextResponse.json({error:"Vous pouvez créer uniquement vos propres tâches."},{status:403});
    parsed.changes.assigned_to=access.authorization.userId;
  }
  let assigneeName: string | null = null;
  if (parsed.changes.assigned_to) {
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
  }

  const { data, error } = await access.authorization.client
    .from("workspace_items")
    .insert({
      ...parsed.changes,
      role_key: access.roleKey,
      created_by: access.authorization.userId,
      updated_by: access.authorization.userId,
    })
    .select(
      "id, role_key, type, title, description, status, due_at, details, assigned_to, created_at, updated_at",
    )
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json(
    {
      item: {
        ...data,
        assignee_name: assigneeName,
      },
    },
    { status: 201 },
  );
}
