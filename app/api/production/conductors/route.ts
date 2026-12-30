import {withActionFeedback} from "@/lib/server-action-feedback";
import {responsibleMemberFor,assignmentFilter} from "@/lib/staff-account";
import {linkNewEdition} from "@/lib/edition-audience";
import { category, storedTitle, validDraftLine } from "@/lib/rundown";
import {draftAssignmentError} from "@/lib/sequence-assignments";
import {readCatalog} from "@/lib/show-catalog-server";
import { editionName } from "@/lib/show-catalog";
import { NextResponse } from "next/server";
import { authorizeProduction } from "@/lib/admin-api";
import { canAccessProductionModule } from "@/lib/production";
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
    .select("id, name, air_date, created_at, updated_at, show_id, workflow_state, planned_start, planned_duration_seconds, edition_theme, presenter_name, opening_text, closing_text")
    
    .order("air_date", { ascending: false })
    .order("created_at",{ascending:false})
    .limit(1000);
  const canReviewAll = authorization.appRole === "admin" ||
    hasBusinessRole(authorization.roleMetiers, "president_directeur_general") ||
    hasBusinessRole(authorization.roleMetiers, "directeur_information") ||
    hasBusinessRole(authorization.roleMetiers, "redacteur_en_chef") ||
    hasBusinessRole(authorization.roleMetiers, "chef_edition");
  if(new URL(request.url).searchParams.get("trash")==="1"){
    if(!canReviewAll)return NextResponse.json({error:"Accès réservé aux responsables."},{status:403});
    query=query.not("archived_at","is",null).neq("workflow_state","archive");
  }else if(canReviewAll && new URL(request.url).searchParams.get("archives")==="1") query=query.eq("workflow_state","archive");
  else query=query.is("archived_at",null);
  if ((hasBusinessRole(authorization.roleMetiers, "journaliste") || hasBusinessRole(authorization.roleMetiers, "correspondant")) && !canReviewAll && (authorization.presentedIds || !canAccessProductionModule(authorization.appRole,authorization.roleMetiers,"presenter",authorization.deniedModules))) {
    const member=await responsibleMemberFor(authorization).catch(()=>undefined);
    if(member===undefined)return NextResponse.json({error:"Liaison du personnel indisponible."},{status:503});
    const { data: assignments, error: assignmentError } = await authorization.client
      .from("production_subjects")
      .select("conductor_id")
      .or(assignmentFilter(authorization.userId,member))
      .is("archived_at", null);
    if (assignmentError) {
      return NextResponse.json({ error: assignmentError.message }, { status: 500 });
    }
    const assignedConductorIds = Array.from(
      new Set((assignments ?? []).map((assignment) => assignment.conductor_id)),
    );
    assignedConductorIds.push(...(authorization.presentedIds??[]));
    if (!assignedConductorIds.length) return NextResponse.json({ conductors: [] });
    query = query.in("id", assignedConductorIds);
  } else if(authorization.presentedIds){
    if(!authorization.presentedIds.length)return NextResponse.json({conductors:[]});
    query=query.in("id",authorization.presentedIds);
  }
  const { data, error } = await query;

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ conductors: data ?? [], canDelete:canReviewAll });
}

async function handlePOST(request: Request) {
  const authorization = await authorizeProduction(request, "writing");
  if ("response" in authorization) return authorization.response;

  const body: unknown = await request.json().catch(()=>null);
  if (
    !isRecord(body) ||
    Object.keys(body).some(key=>!["name","airDate","showId","start","minutes","subtitle","sequences","presenter","opening","closing"].includes(key)) ||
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
    let showNameFromCatalog:string|undefined;
    if(body.showId!=="custom"){
      try{const show=(await readCatalog(authorization.client)).find(s=>s.id===body.showId&&!s.archive);showNameFromCatalog=show?.name;}catch{return NextResponse.json({error:"Catalogue indisponible."},{status:503});}
    }
    const name=body.showId==="custom"?body.name.split(" · ")[0].trim():showNameFromCatalog;
    if(!name||typeof body.start!=="string"||typeof body.minutes!=="number"||typeof body.subtitle!=="string"||
      body.subtitle.length>80||editionName(name,body.start,body.minutes,body.subtitle)!==body.name){
      return NextResponse.json({error:"Vérifiez l’émission, le créneau et le thème."},{status:400});
    }
  }
  const sequences:unknown=body.sequences===undefined?[]:body.sequences;
  if(!Array.isArray(sequences)||sequences.length>100||!sequences.every(validDraftLine)){
    return NextResponse.json({error:"Vérifiez les titres, durées et contenus des séquences (100 maximum)."},{status:400});
  }
  for(const item of sequences){const invalid=draftAssignmentError(storedTitle(item.kind,item.title),category(item.kind),item.responsibleMemberId,item.speakerIds??[]);if(invalid)return NextResponse.json({error:invalid},{status:400});}
  const showName=body.name.split(" · ")[0].trim();
  const {presenter="",opening="",closing=""}=body;
  if(typeof presenter!=="string"||presenter.length>200||typeof opening!=="string"||opening.length>5000||typeof closing!=="string"||closing.length>5000)
    return NextResponse.json({error:"Vérifiez la présentation et les textes d’antenne."},{status:400});
  const header={presenter_name:presenter.trim(),opening_text:opening.trim(),closing_text:closing.trim(),name:body.name.trim(),air_date:body.airDate,created_by:authorization.userId,show_id:typeof body.showId==="string"?body.showId:null,planned_start:typeof body.start==="string"?body.start:null,planned_duration_seconds:typeof body.minutes==="number"?body.minutes*60:null,edition_theme:typeof body.subtitle==="string"?body.subtitle.trim():""};
  const rows=sequences.map((item,position)=>({position,show_name:showName,subject_type:category(item.kind),title:storedTitle(item.kind,item.title),angle:item.summary.trim(),duration_seconds:item.seconds,guest_names:item.guests.split(",").map(s=>s.trim()).filter(Boolean),script:item.script,studio_notes:item.notes,block_id:item.blockId??null,block_title:item.blockTitle??"",responsible_member_id:item.responsibleMemberId??null,booked_speaker_ids:item.speakerIds??[]}));
  let {data,error}=await authorization.client.rpc("create_tv_edition",{h:header,lines:rows});
  if(error?.code==="23505"){
    // The historical (name, air_date) constraint also covers archived and trashed rows.
    const day=await authorization.client.from("production_conductors")
      .select("id,name,air_date,created_at,updated_at,show_id,workflow_state,presenter_name,opening_text,closing_text,archived_at,planned_start,planned_duration_seconds,edition_theme")
      .eq("air_date",header.air_date);
    if(day.error)return NextResponse.json({error:"Impossible de vérifier les éditions de cette date."},{status:503});
    const entries=day.data??[];
    const regular=header.show_id&&header.show_id!=="custom";
    const active=entries.find(c=>!c.archived_at&&(c.name===header.name||(regular&&c.show_id===header.show_id)));
    if(active)return NextResponse.json({conductor:active,existing:true});
    if(entries.some(c=>c.archived_at&&c.name===header.name)){
      for(let version=2;version<=entries.length+2;version++){
        const suffix=" · V"+version;
        const name=header.name.slice(0,120-suffix.length).trimEnd()+suffix;
        const match=entries.find(c=>c.name===name);
        if(match?.archived_at)continue;
        if(match)return NextResponse.json({conductor:match,existing:true});
        ({data,error}=await authorization.client.rpc("create_tv_edition",{h:{...header,name},lines:rows}));
        break;
      }
    }
  }
  if(error)return NextResponse.json({error:error.code==="23505"?"Conflit de création. Vérifiez les éditions de cette date et les réservations des intervenants.":error.message},{status:error.code==="23505"?409:error.code==="23514"||error.code==="23503"?400:500});
  const audienceReady=await linkNewEdition(authorization.client,data);
  return NextResponse.json({conductor:data,audienceReady,sequenceCount:rows.length},{status:201});
}

export const POST=withActionFeedback(handlePOST,(_b,r)=>r.existing?{kind:"info",title:"Conducteur déjà existant"}:{kind:"success",title:"Conducteur créé",description:r.audienceReady===false?"Le lien de participation reste à vérifier.":undefined});
