import { NextResponse } from "next/server";
import { authorizeProduction } from "@/lib/admin-api";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function isOrder(value: unknown): value is string[] {
  return Array.isArray(value) && value.length > 0 && value.length <= 500 &&
    value.every((id) => typeof id === "string" && UUID.test(id)) &&
    new Set(value.map((id) => id.toLowerCase())).size === value.length;
}

export async function POST(request: Request, { params }: { params: { conductorId: string } }) {
  const auth = await authorizeProduction(request, "writing");
  if ("response" in auth) return auth.response;
  if (!UUID.test(params.conductorId)) return NextResponse.json({ error: "Conducteur introuvable." }, { status: 404 });
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body) ||
      Object.keys(body).some((key) => key !== "expected" && key !== "order") ||
      !isOrder(body.expected) || !isOrder(body.order) || body.expected.length !== body.order.length ||
      !body.order.every((id: string) => body.expected.includes(id))) {
    return NextResponse.json({ error: "Ordre de séquences invalide." }, { status: 400 });
  }
  const { error } = await auth.client.rpc("reorder_production_subjects", {
    p_conductor_id: params.conductorId, p_expected: body.expected, p_order: body.order, p_actor: auth.userId,
  });
  if (error) {
    const status = error.code === "40001" || error.code === "55000" ? 409 :
      error.code === "P0002" ? 404 : error.code === "22023" ? 400 :
      error.code === "PGRST202" || error.code === "42883" ? 503 : 500;
    return NextResponse.json({ error: status === 409 ? (error.code === "55000" ? "Une séquence est à l’antenne : réorganisation suspendue." : "L’ordre a changé. Rechargez le conducteur.") :
      status === 404 ? "Conducteur introuvable." : status === 400 ? "Ordre invalide." :
      status === 503 ? "La migration 0021 doit être installée." : "Impossible de réorganiser les séquences." }, { status });
  }
  return NextResponse.json({ reordered: true });
}
