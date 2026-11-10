import { NextResponse } from "next/server";
import { authorizeProduction } from "@/lib/admin-api";
import { canManageEditorial } from "@/lib/editorial";
import { hasBusinessRole } from "@/lib/types";
import {
  opusConfigured, opusRequest, opusProjectId, opusString, validVideoUrl,
  parseClips, parseSocialAccounts, unwrapData, OpusClipError,
} from "@/lib/opusclip";

export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CLIP_ID = /^[a-zA-Z0-9_-]{1,100}$/;
const ID = /^[a-zA-Z0-9_.-]{1,200}$/;
const cleanError = (error: unknown) =>
  NextResponse.json({ error: error instanceof OpusClipError ? error.message : "Opération OpusClip indisponible." },
    { status: error instanceof OpusClipError ? error.status : 502 });

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function manager(auth: {appRole: Parameters<typeof canManageEditorial>[0]; roleMetiers: Parameters<typeof canManageEditorial>[1]}) {
  return canManageEditorial(auth.appRole, auth.roleMetiers);
}
function configError() {
  return NextResponse.json({ error: "La clé OpusClip n'est pas encore configurée côté serveur." }, { status: 503 });
}

export async function GET(request: Request) {
  const auth = await authorizeProduction(request, "digital");
  if ("response" in auth) return auth.response;
  const url = new URL(request.url);
  const resource = url.searchParams.get("resource") ?? "overview";
  if (resource === "overview") {
    const [projects, posts] = await Promise.all([
      auth.client.from("opusclip_projects").select("id,external_project_id,source_url,title,status,error_note,created_at").order("created_at", {ascending:false}).limit(40),
      auth.client.from("opusclip_posts").select("id,project_id,clip_id,post_account_id,platform,title,mode,publish_at,status,external_schedule_id,created_at").order("created_at", {ascending:false}).limit(50),
    ]);
    if (projects.error || posts.error) {
      return NextResponse.json({configured:opusConfigured(),storageReady:false,canCreate:false,canPublish:false,projects:[],posts:[]});
    }
    return NextResponse.json({
      configured: opusConfigured(), storageReady:true,
      canCreate: manager(auth) || hasBusinessRole(auth.roleMetiers,"community_manager"),
      canPublish: manager(auth),
      projects: projects.data ?? [], posts: posts.data ?? [],
    });
  }
  if (!opusConfigured()) return configError();
  try {
    if (resource === "accounts") {
      const data = await opusRequest("/social-accounts?q=mine");
      return NextResponse.json({accounts: parseSocialAccounts(data)});
    }
    if (resource === "templates") {
      const data = unwrapData(await opusRequest("/brand-templates?q=mine"));
      const rows = Array.isArray(data) ? data : (record(data) && Array.isArray(data.list) ? data.list : []);
      return NextResponse.json({templates: rows.filter(record).map(row => ({
        id: typeof row.brandTemplateId === "string" ? row.brandTemplateId : "",
        name: typeof row.name === "string" ? row.name : typeof row.title === "string" ? row.title : "Modèle",
      })).filter(row => row.id)});
    }
    if (resource === "clips") {
      const id = url.searchParams.get("projectId");
      if (!id || !UUID.test(id)) return NextResponse.json({error:"Projet invalide."},{status:400});
      const {data: project, error} = await auth.client.from("opusclip_projects")
        .select("external_project_id").eq("id",id).maybeSingle();
      if (error) return NextResponse.json({error:"Impossible de récupérer ce projet."},{status:500});
      if (!project?.external_project_id) return NextResponse.json({clips:[], processing:true});
      const data = await opusRequest("/exportable-clips?q=findByProjectId&projectId="+encodeURIComponent(project.external_project_id));
      const clips = parseClips(data);
      return NextResponse.json({clips,processing:clips.length===0});
    }
    return NextResponse.json({error:"Ressource inconnue."},{status:400});
  } catch (error) { return cleanError(error); }
}

export async function POST(request: Request) {
  const auth = await authorizeProduction(request, "digital");
  if ("response" in auth) return auth.response;
  if (!opusConfigured()) return configError();
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({error:"JSON invalide."},{status:400}); }
  if (!record(body)) return NextResponse.json({error:"Paramètres invalides."},{status:400});
  const action = body.action;

  if (action === "create") {
    if (!(manager(auth) || hasBusinessRole(auth.roleMetiers,"community_manager"))) {
      return NextResponse.json({error:"Création réservée au pôle digital."},{status:403});
    }
    if (body.confirm !== true || !validVideoUrl(body.videoUrl) ||
      !opusString(body.title, 200) || ![30,60,90].includes(body.maxSeconds as number) ||
      !["portrait","landscape","square"].includes(body.aspectRatio as string) ||
      (body.brandTemplateId !== undefined && body.brandTemplateId !== "" && !opusString(body.brandTemplateId,120))) {
      return NextResponse.json({error:"Vérifier l'URL HTTPS, le titre, les paramètres et la confirmation du coût."},{status:400});
    }
    const {data: project,error:insertError} = await auth.client.from("opusclip_projects").insert({
      source_url:body.videoUrl, title:(body.title as string).trim(), created_by:auth.userId, status:"submitting",
    }).select("id").single();
    if (insertError || !project) return NextResponse.json({error:"Impossible d'enregistrer le projet OpusClip."},{status:503});
    try {
      const response = await opusRequest("/clip-projects",{
        method:"POST",
        body:JSON.stringify({
          videoUrl:body.videoUrl,
          uploadedVideoAttr:{title:(body.title as string).trim()},
          curationPref:{model:"ClipAnything",clipDurations:[[0,body.maxSeconds]],genre:"Auto"},
          renderPref:{layoutAspectRatio:body.aspectRatio},
          ...(body.brandTemplateId ? {brandTemplateId:body.brandTemplateId}:{}),
        }),
      });
      const externalId = opusProjectId(response);
      await auth.client.from("opusclip_projects").update({
        external_project_id:externalId, status:externalId?"processing":"uncertain",
        error_note:externalId?"":"OpusClip a accepté la demande mais l'identifiant du projet n'a pas été reconnu.",
        updated_at:new Date().toISOString(),
      }).eq("id",project.id);
      if (!externalId) return NextResponse.json({error:"Projet transmis, réponse OpusClip non reconnue. Vérifier dans OpusClip avant de recommencer.",projectId:project.id},{status:202});
      return NextResponse.json({projectId:project.id,externalProjectId:externalId},{status:201});
    } catch(error) {
      await auth.client.from("opusclip_projects").update({
        status:"uncertain",error_note:"Transmission incertaine. Vérifier OpusClip avant toute nouvelle tentative.",
        updated_at:new Date().toISOString(),
      }).eq("id",project.id);
      return cleanError(error);
    }
  }

  if (!manager(auth)) return NextResponse.json({error:"Une validation éditoriale est requise avant toute publication."},{status:403});

  if (action === "cancel") {
    if (body.confirm !== true || !opusString(body.postId,40) || !UUID.test(body.postId as string)) {
      return NextResponse.json({error:"Annulation non confirmée."},{status:400});
    }
    const {data:post,error} = await auth.client.from("opusclip_posts")
      .select("id,status,external_schedule_id").eq("id",body.postId).maybeSingle();
    if (error || !post) return NextResponse.json({error:"Programmation introuvable."},{status:404});
    if (post.status!=="scheduled" || !post.external_schedule_id || !ID.test(post.external_schedule_id)) {
      return NextResponse.json({error:"Cette programmation ne peut plus être annulée."},{status:409});
    }
    try {
      await opusRequest("/publish-schedules/"+encodeURIComponent(post.external_schedule_id),{method:"DELETE"});
      await auth.client.from("opusclip_posts").update({status:"cancelled",updated_at:new Date().toISOString()}).eq("id",post.id);
      return NextResponse.json({cancelled:true});
    } catch(error){return cleanError(error);}
  }

  if (action !== "publish" && action !== "schedule") return NextResponse.json({error:"Action inconnue."},{status:400});
  if (body.confirm !== true || !opusString(body.requestKey,40) || !UUID.test(body.requestKey as string) ||
      !opusString(body.projectId,40) || !UUID.test(body.projectId as string) ||
      !opusString(body.clipId,100) || !CLIP_ID.test(body.clipId as string) ||
      !opusString(body.postAccountId,200) || !ID.test(body.postAccountId as string) ||
      !opusString(body.title,200) || (body.description !== undefined && (typeof body.description!=="string" || body.description.length>2200))) {
    return NextResponse.json({error:"Paramètres de publication incomplets ou confirmation absente."},{status:400});
  }
  const scheduleTime = typeof body.publishAt==="string" ? new Date(body.publishAt) : null;
  if (action==="schedule" && (!scheduleTime || Number.isNaN(scheduleTime.getTime()) || scheduleTime.getTime()<Date.now()+5*60000)) {
    return NextResponse.json({error:"Choisir un horaire futur (au moins 5 minutes)."}, {status:400});
  }
  const {data:already}=await auth.client.from("opusclip_posts").select("id,status")
    .eq("request_key",body.requestKey).maybeSingle();
  if (already) return NextResponse.json({postId:already.id,status:already.status,reused:true});

  const {data:project,error:projectError}=await auth.client.from("opusclip_projects")
    .select("id,external_project_id").eq("id",body.projectId).maybeSingle();
  if (projectError || !project?.external_project_id) return NextResponse.json({error:"Projet OpusClip non disponible."},{status:404});
  try {
    const [accountPayload,clipPayload] = await Promise.all([
      opusRequest("/social-accounts?q=mine"),
      opusRequest("/exportable-clips?q=findByProjectId&projectId="+encodeURIComponent(project.external_project_id)),
    ]);
    const account = parseSocialAccounts(accountPayload).find(item=>item.postAccountId===body.postAccountId && item.subAccountId===(typeof body.subAccountId==="string"?body.subAccountId:null));
    const clip = parseClips(clipPayload).find(item=>item.clipId===body.clipId);
    if (!account || !clip) return NextResponse.json({error:"Extrait ou compte social non disponible dans OpusClip."},{status:409});
    const {data:post,error:insertError}=await auth.client.from("opusclip_posts").insert({
      request_key:body.requestKey,project_id:project.id,clip_id:clip.clipId,
      post_account_id:account.postAccountId, sub_account_id:account.subAccountId, platform:account.platform,
      title:(body.title as string).trim(),description:typeof body.description==="string"?body.description:"",
      mode:action,publish_at:action==="schedule"?scheduleTime?.toISOString():null,
      created_by:auth.userId,status:"dispatching",
    }).select("id").single();
    if (insertError || !post) return NextResponse.json({error:"Publication déjà en cours pour ce clip et ce compte, ou stockage indisponible."},{status:409});
    try {
      const response=await opusRequest(action==="schedule"?"/publish-schedules":"/post-tasks",{
        method:"POST",
        body:JSON.stringify({
          projectId:project.external_project_id,clipId:clip.clipId,
          postAccountId:account.postAccountId,
          ...(account.subAccountId?{subAccountId:account.subAccountId}:{}),
          postDetail:{title:(body.title as string).trim(),mediaType:"video",
            custom:{description:typeof body.description==="string"?body.description:"",privacy:"public"}},
          ...(action==="schedule"?{publishAt:scheduleTime?.toISOString()}:{}),
        }),
      });
      const data=unwrapData(response);
      const scheduleId=record(data)&&typeof data.scheduleId==="string"?data.scheduleId:null;
      const status=action==="schedule"&&!scheduleId?"uncertain":action==="schedule"?"scheduled":"submitted";
      const {error:saveError}=await auth.client.from("opusclip_posts").update({
        status,external_schedule_id:scheduleId,updated_at:new Date().toISOString(),
      }).eq("id",post.id);
      if (saveError) return NextResponse.json({postId:post.id,status:"uncertain",warning:"OpusClip a répondu, mais l'enregistrement local doit être vérifié."},{status:202});
      return NextResponse.json({postId:post.id,status,scheduleId},{status:action==="schedule"?201:202});
    }catch(error){
      await auth.client.from("opusclip_posts").update({status:"uncertain",updated_at:new Date().toISOString()}).eq("id",post.id);
      return NextResponse.json({error:"Opération potentiellement transmise : vérifier dans OpusClip avant de réessayer.",postId:post.id},{status:502});
    }
  }catch(error){return cleanError(error);}
}
