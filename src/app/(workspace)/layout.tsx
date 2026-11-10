import { redirect } from "next/navigation";
import { WorkspaceShell } from "@/components/workspace-shell";
import { hasSupabaseConfig } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export default async function WorkspaceLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  if (!hasSupabaseConfig()) {
    return <main className="login-wrap"><section className="login-card"><div className="brand-mark">TV+</div><p className="eyebrow">TV+ Afrique · Nouveau socle</p><h1>Configuration requise</h1><p className="subhead">L’application attend ses variables Supabase. Aucun contenu de démonstration n’est affiché.</p></section></main>;
  }
  const supabase = await createClient();
  if (!supabase) return null;
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/connexion");
  const [{ data: profile }, { data: permissions }] = await Promise.all([
    supabase.from("profiles").select("full_name,status").eq("id", user.id).maybeSingle(),
    supabase.rpc("my_permissions"),
  ]);
  return <WorkspaceShell email={user.email || "Compte TV+"} fullName={profile?.full_name || ""} status={profile?.status || "pending"} permissions={(permissions || []) as string[]}>{children}</WorkspaceShell>;
}
