import { category, storedTitle, validLine } from "@/lib/rundown";
import { SHOWS, editionName } from "@/lib/show-catalog";
import { NextResponse } from "next/server";
import { authorizeProduction } from "@/lib/admin-api";
import { hasBusinessRole } from "@/lib/types";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isIsoDate(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(`${value}T00:00:00.000Z`)) &&
    new Date(`${value}T00:00:00.000Z`).toISOString().slice(0, 10) === value
  );
}

export async function GET(request: Request) {
  const authorization = await authorizeProduction(request, ["writing", "timeline", "presenter"]);
  if ("response" in authorization) return authorization.response;

  let query = authorization.client
    .from("production_conductors")
    .select("id, name, air_date, created_at, updated_at")
    .is("archived_at", null)
    .order("air_date", { ascending: false })
    .limit(100);
  const canReviewAll = authorization.appRole === "admin" ||
    hasBusinessRole(authorization.roleMetiers, "directeur_information") ||
    hasBusinessRole(authorization.roleMetiers, "redacteur_en_chef") ||
    hasBusinessRole(authorization.roleMetiers, "chef_edition");
  if ((hasBusinessRole(authorization.roleMetiers, "journaliste") || hasBusinessRole(authorization.roleMetiers, "correspondant")) && !canReviewAll) {
    const { data: assignments, error: assignmentError } = await authorization.client
      .from("production_subjects")
      .select("conductor_id")
      .eq("jri_id", authorization.userId)
      .is("archived_at", null);
    if (assignmentError) {
      return NextResponse.json({ error: assignmentError.message }, { status: 500 });
    }
    const assignedConductorIds = Array.from(
      new Set((assignments ?? []).map((assignment) => assignment.conductor_id)),
    );
    if (!assignedConductorIds.length) return NextResponse.json({ conductors: [] });
    query = query.in("id", assignedConductorIds);
  }
  const { data, error } = await query;

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ conductors: data ?? [] });
}

export async function POST(request: Request) {
  const authorization = await authorizeProduction(request, "writing");
  if ("response" in authorization) return authorization.response;

  const body: unknown = await request.json().catch(()=>null);
  if (
    !isRecord(body) ||
    Object.keys(body).some(key=>!["name","airDate","showId","start","minutes","subtitle","sequences"].includes(key)) ||
    typeof body.name !== "string" ||
    !body.name.trim() ||
    body.name.trim().length > 120 ||
    !isIsoDate(body.airDate)
  ) {
    return NextResponse.json(
      { error: "Un nom de conducteur et une date de diffusion valides sont obligatoires." },
      { status: 400 },
    );
  }

  // Older clients can still submit a plain name and air date.
  if(["showId","start","minutes","subtitle"].some(key=>key in body)){
    const show=SHOWS.find(s=>s.id===body.showId);
    const name=body.showId==="custom"?body.name.split(" · ")[0].trim():show?.name;
    if(!name||typeof body.start!=="string"||typeof body.minutes!=="number"||typeof body.subtitle!=="string"||
      body.subtitle.length>80||editionName(name,body.start,body.minutes,body.subtitle)!==body.name){
      return NextResponse.json({error:"Vérifiez l’émission, le créneau et le thème."},{status:400});
    }
  }
  const sequences:unknown=body.sequences===undefined?[]:body.sequences;
  if(!Array.isArray(sequences)||sequences.length>100||!sequences.every(validLine)){
    return NextResponse.json({error:"Vérifiez les titres, durées et contenus des séquences (100 maximum)."},{status:400});
  }
  const showName=body.name.split(" · ")[0].trim();
  const { data, error } = await authorization.client
    .from("production_conductors")
    .insert({
      name: body.name.trim(),
      air_date: body.airDate,
      created_by: authorization.userId,
    })
    .select("id, name, air_date, created_at, updated_at")
    .single();

  if (error) {
    const status = error.code === "23505" ? 409 : 500;
    return NextResponse.json(
      {
        error:
          error.code === "23505"
            ? "Un conducteur portant ce nom existe déjà pour cette date."
            : error.message,
      },
      { status },
    );
  }
  if(sequences.length){
    const rows=sequences.map((item,position)=>({
      conductor_id:data.id,position,show_name:showName,subject_type:category(item.kind),
      title:storedTitle(item.kind,item.title),angle:item.summary.trim(),
      duration_seconds:item.seconds,guest_names:item.guests.split(",").map((s:string)=>s.trim()).filter(Boolean),
      script:item.script,studio_notes:item.notes,created_by:authorization.userId,updated_by:authorization.userId
    }));
    const saved=await authorization.client.from("production_subjects").insert(rows);
    if(saved.error){
      // Only retire the new empty header. Never archive an edition with saved sequences.
      const check=await authorization.client.from("production_subjects").select("id").eq("conductor_id",data.id).limit(1);
      if(!check.error&&check.data?.length===0){
        const rollback=await authorization.client.from("production_conductors").update({archived_at:new Date().toISOString()})
          .eq("id",data.id).eq("created_by",authorization.userId).select("id").single();
        if(!rollback.error)return NextResponse.json({error:"Séquences non enregistrées. Le brouillon est conservé, réessayez."},{status:500});
      }
      return NextResponse.json({error:"Édition créée, séquences non confirmées. Vérifiez le conducteur avant de réessayer."},{status:500});
    }
  }
  return NextResponse.json({ conductor: data, sequenceCount:sequences.length }, { status: 201 });
}
