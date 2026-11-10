"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

function value(formData: FormData, key: string) { return String(formData.get(key) || "").trim(); }

export async function createSubject(formData: FormData) {
  const supabase = await createClient();
  if (!supabase) redirect("/redaction/sujets?error=config");
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/connexion");
  const { data: profile } = await supabase.from("profiles").select("organization_id").eq("id", user.id).maybeSingle();
  const title = value(formData, "title");
  const { error } = await supabase.from("subjects").insert({
    organization_id: profile?.organization_id,
    title,
    description: value(formData, "description"),
    angle: value(formData, "angle"),
    category: value(formData, "category") || "autres",
    priority: value(formData, "priority") || "normale",
    due_at: value(formData, "due_at") || null,
    created_by: user.id,
  });
  if (error) redirect("/redaction/sujets?error=save");
  revalidatePath("/");
  revalidatePath("/redaction/sujets");
  redirect("/redaction/sujets?created=1");
}

export async function transitionSubject(formData: FormData) {
  const supabase = await createClient();
  if (!supabase) redirect("/redaction/sujets?error=config");
  const id = value(formData, "subject_id");
  const nextState = value(formData, "next_state");
  const reason = value(formData, "reason");
  const { error } = await supabase.rpc("transition_subject", { subject_id: id, next_state: nextState, reason });
  if (error) redirect("/redaction/sujets?error=transition");
  revalidatePath("/");
  revalidatePath("/redaction/sujets");
  redirect("/redaction/sujets?updated=1");
}

export async function assignSubject(formData: FormData) {
  const supabase = await createClient();
  if (!supabase) redirect("/redaction/sujets?error=config");
  const subjectId = value(formData, "subject_id");
  const profileId = value(formData, "profile_id");
  if (!profileId) redirect("/redaction/sujets?error=assignment");
  const assignmentRole = value(formData, "assignment_role") || "responsable";
  const { error } = await supabase.rpc("assign_subject", { subject_id: subjectId, profile_id: profileId, assignment_role: assignmentRole });
  if (error) redirect("/redaction/sujets?error=assignment");
  revalidatePath("/redaction/sujets");
  redirect("/redaction/sujets?assigned=1");
}

export async function addSubjectComment(formData: FormData) {
  const supabase = await createClient();
  if (!supabase) redirect("/redaction/sujets?error=config");
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/connexion");
  const subjectId = value(formData, "subject_id");
  const body = value(formData, "body");
  const { data: subject } = await supabase.from("subjects").select("organization_id").eq("id", subjectId).maybeSingle();
  if (!subject) redirect("/redaction/sujets?error=comment");
  const { error } = await supabase.from("subject_comments").insert({ organization_id: subject.organization_id, subject_id: subjectId, author_id: user.id, body });
  if (error) redirect("/redaction/sujets?error=comment");
  revalidatePath("/redaction/sujets");
  redirect("/redaction/sujets?commented=1");
}

export async function createNewsItem(formData: FormData) {
  const supabase = await createClient();
  if (!supabase) redirect("/veille?error=config");
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/connexion");
  const { data: profile } = await supabase.from("profiles").select("organization_id").eq("id", user.id).maybeSingle();
  const link = value(formData, "url");
  const { error } = await supabase.from("news_items").insert({
    organization_id: profile?.organization_id,
    title: value(formData, "title"),
    summary: value(formData, "summary"),
    url: link || null,
    category: value(formData, "category") || "autres",
    created_by: user.id,
  });
  if (error) redirect("/veille?error=save");
  revalidatePath("/");
  revalidatePath("/veille");
  redirect("/veille?created=1");
}

export async function verifyNewsItem(formData: FormData) {
  const supabase = await createClient();
  if (!supabase) redirect("/veille?error=config");
  const status = value(formData, "verification_status");
  if (!["verified", "disputed", "false", "unverified"].includes(status)) redirect("/veille?error=verification");
  const { error } = await supabase.rpc("verify_news_item", { target_news_item_id: value(formData, "news_id"), next_verification_status: status });
  if (error) redirect("/veille?error=verification");
  revalidatePath("/");
  revalidatePath("/veille");
  redirect("/veille?verified=1");
}

export async function setMemberStatus(formData: FormData) {
  const supabase = await createClient();
  if (!supabase) redirect("/admin?error=config");
  const { error } = await supabase.rpc("admin_set_profile_status", {
    target_profile_id: value(formData, "profile_id"),
    next_status: value(formData, "status"),
  });
  if (error) redirect("/admin?error=status");
  revalidatePath("/admin");
  redirect("/admin?updated=1");
}

export async function grantMemberRole(formData: FormData) {
  const supabase = await createClient();
  if (!supabase) redirect("/admin?error=config");
  const expiration = value(formData, "expires_at");
  const { error } = await supabase.rpc("admin_grant_profile_role", {
    target_profile_id: value(formData, "profile_id"),
    target_role_key: value(formData, "role_key"),
    role_expires_at: expiration ? new Date(expiration).toISOString() : null,
  });
  if (error) redirect("/admin?error=role");
  revalidatePath("/admin");
  redirect("/admin?roleGranted=1");
}

export async function revokeMemberRole(formData: FormData) {
  const supabase = await createClient();
  if (!supabase) redirect("/admin?error=config");
  const { error } = await supabase.rpc("admin_revoke_profile_role", {
    target_profile_id: value(formData, "profile_id"),
    target_role_key: value(formData, "role_key"),
  });
  if (error) redirect("/admin?error=role");
  revalidatePath("/admin");
  redirect("/admin?roleRevoked=1");
}
