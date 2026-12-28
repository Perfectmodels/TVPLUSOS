import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { authorizeProduction } from "@/lib/admin-api";

const ACCEPTED: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const MAX_BYTES = 8 * 1024 * 1024;

export async function POST(request: Request) {
  const auth = await authorizeProduction(request,"cms");
  if ("response" in auth) return auth.response;
  const allowed = ["directeur_information", "redacteur_en_chef", "chef_edition", "journaliste", "correspondant","redacteur_web","chef_service_web"];
  if (auth.appRole === "en_attente" || (auth.appRole !== "admin" && !auth.roleMetiers.some(role => allowed.includes(role)))) {
    return NextResponse.json({ error: "Accès réservé à la rédaction." }, { status: 403 });
  }
  let form: FormData;
  try { form = await request.formData(); } catch {
    return NextResponse.json({ error: "Le fichier transmis est invalide." }, { status: 400 });
  }
  const file = form.get("image");
  if (!(file instanceof File) || !ACCEPTED[file.type] || !file.size || file.size > MAX_BYTES) {
    return NextResponse.json({ error: "Choisissez une image JPEG, PNG ou WebP de 8 Mo maximum." }, { status: 400 });
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return NextResponse.json({ error: "Stockage des médias non configuré." }, { status: 503 });
  const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const bucket = process.env.CMS_MEDIA_BUCKET || "cms-media";
  const path = `articles/${auth.userId}/${randomUUID()}.${ACCEPTED[file.type]}`;
  const upload = await admin.storage.from(bucket).upload(path, file, { contentType: file.type, upsert: false, cacheControl: "3600" });
  if (upload.error) {
    return NextResponse.json({ error: `Échec du téléversement : ${upload.error.message}` }, { status: 500 });
  }
  const { data: publicData } = admin.storage.from(bucket).getPublicUrl(path);
  const imageUrl = publicData.publicUrl;
  const { data: media, error } = await admin.from("cms_media").insert({
    title: file.name.slice(0, 200), media_type: "image", url: imageUrl, thumbnail_url: imageUrl,
    alt_text: "", uploaded_by: auth.userId,
  }).select("id,url,title").single();
  if (error) {
    await admin.storage.from(bucket).remove([path]);
    return NextResponse.json({ error: `Image transmise, mais enregistrement impossible : ${error.message}` }, { status: 500 });
  }
  return NextResponse.json({ media }, { status: 201 });
}
