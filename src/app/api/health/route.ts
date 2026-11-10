import { NextResponse } from "next/server";
import { hasSupabaseConfig } from "@/lib/supabase/config";

export function GET() {
  return NextResponse.json({ status: "ok", databaseConfigured: hasSupabaseConfig() }, { status: 200 });
}
