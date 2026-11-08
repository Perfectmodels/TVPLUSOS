import { NextResponse } from "next/server";

// Editorial news intake is automatic. Individual journalists edit the generated CMS draft,
// rather than creating a parallel manual watch item.
export async function POST() {
  return NextResponse.json({ error: "La veille est exclusivement automatique. Les actualités détectées apparaissent dans « En attente »." }, { status: 405, headers: { Allow: "GET" } });
}
