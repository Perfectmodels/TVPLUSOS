import { NextResponse } from "next/server";
import { authorizeAdmin } from "@/lib/admin-api";
import { validAccountPassword, ACCOUNT_PASSWORD_HINT } from "@/lib/account-password";

export async function POST(request: Request, { params }: { params: { userId: string } }) {
  const auth = await authorizeAdmin(request);
  if ("response" in auth) return auth.response;
  const id = params.userId;
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) {
    return NextResponse.json({ error: "Compte introuvable." }, { status: 404 });
  }
  const body = await request.json().catch(() => null);
  if (!validAccountPassword(body?.password)) {
    return NextResponse.json({ error: ACCOUNT_PASSWORD_HINT }, { status: 400 });
  }
  const { data: profile, error: profileError } = await auth.client
    .from("profiles").select("id").eq("id", id).maybeSingle();
  if (profileError) return NextResponse.json({ error: "Vérification du compte impossible." }, { status: 503 });
  if (!profile) return NextResponse.json({ error: "Compte introuvable." }, { status: 404 });
  // Never include this credential in the audit trail or response.
  const { error } = await auth.client.auth.admin.updateUserById(id, { password: body.password });
  if (error) return NextResponse.json({ error: "Modification refusée. Vérifiez les exigences de sécurité du mot de passe." }, { status: 400 });
  const audit = await auth.client.from("activity_log").insert({
    actor_id: auth.userId, entity_id: id, role_key: "administration",
    action: "update", summary: "Réinitialisation administrative du mot de passe",
  });
  return NextResponse.json({ success: true, auditWarning: !!audit.error }, { headers: { "Cache-Control": "no-store" } });
}
