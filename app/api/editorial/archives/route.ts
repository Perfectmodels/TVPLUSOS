import { NextResponse } from "next/server";
import { authorizeProduction } from "@/lib/admin-api";
import { canManageEditorial } from "@/lib/editorial";
import {archiveSearchParams} from "@/lib/archive-search";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stringList(value: unknown, maxItems: number, maxLength: number) {
  return Array.isArray(value) && value.length <= maxItems &&
    value.every((item) => typeof item === "string" && item.trim().length > 0 && item.trim().length <= maxLength)
    ? value.map((item) => item.trim())
    : null;
}

function validUrl(value: string) {
  if (!value) return true;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch { return false; }
}

export async function GET(request: Request) {
  const authorization = await authorizeProduction(request, "archives",["editorial","writing","timeline","digital"]);
  if ("response" in authorization) return authorization.response;
  const search=archiveSearchParams(new URL(request.url).searchParams);
  if(!search)return NextResponse.json({error:"Filtres de recherche invalides."},{status:400});
  let requestQuery=authorization.client.from("editorial_archives")
    .select("id, event_id, subject_id, publication_id, title, summary, format, country, people, topics, rights, storage_url, original_date, metadata, indexed_by, created_at",{count:"exact"})
    .is("archived_at",null)
    .order("original_date",{ascending:false,nullsFirst:false}).order("id",{ascending:true})
    .range((search.page-1)*search.pageSize,search.page*search.pageSize-1);
  if(search.q)requestQuery=requestQuery.or(`title.ilike.%${search.q}%,summary.ilike.%${search.q}%,country.ilike.%${search.q}%,format.ilike.%${search.q}%`);
  // Exact indexed tags: filter across the whole catalogue, not only the current page.
  if(search.person)requestQuery=requestQuery.contains("people",[search.person]);
  if(search.topic)requestQuery=requestQuery.contains("topics",[search.topic]);
  if(search.country)requestQuery=requestQuery.eq("country",search.country);
  if(search.format)requestQuery=requestQuery.eq("format",search.format);
  if(search.from)requestQuery=requestQuery.gte("original_date",search.from);
  if(search.to)requestQuery=requestQuery.lte("original_date",search.to);
  const {data,error,count}=await requestQuery;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const eventIds = Array.from(new Set((data ?? []).flatMap((item) => item.event_id ? [item.event_id] : [])));
  const subjectIds = Array.from(new Set((data ?? []).flatMap((item) => item.subject_id ? [item.subject_id] : [])));
  const publicationIds = Array.from(new Set((data ?? []).flatMap((item) => item.publication_id ? [item.publication_id] : [])));
  const [events, subjects, publications] = await Promise.all([
    eventIds.length ? authorization.client.from("editorial_events").select("id, title").in("id", eventIds) : Promise.resolve({ data: [], error: null }),
    subjectIds.length ? authorization.client.from("production_subjects").select("id, title").in("id", subjectIds) : Promise.resolve({ data: [], error: null }),
    publicationIds.length ? authorization.client.from("editorial_publications").select("id, title").in("id", publicationIds) : Promise.resolve({ data: [], error: null }),
  ]);
  const relationError = events.error ?? subjects.error ?? publications.error;
  if (relationError) return NextResponse.json({ error: relationError.message }, { status: 500 });
  const eventNames = new Map((events.data ?? []).map((row) => [row.id, row.title]));
  const subjectNames = new Map((subjects.data ?? []).map((row) => [row.id, row.title]));
  const publicationNames = new Map((publications.data ?? []).map((row) => [row.id, row.title]));
  return NextResponse.json({ total: count, page: search.page, pageSize: search.pageSize, archives: (data ?? []).map((item) => ({
    ...item,
    event_title: item.event_id ? eventNames.get(item.event_id) ?? null : null,
    subject_title: item.subject_id ? subjectNames.get(item.subject_id) ?? null : null,
    publication_title: item.publication_id ? publicationNames.get(item.publication_id) ?? null : null,
  })) });
}

export async function POST(request: Request) {
  const authorization = await authorizeProduction(request, "archives",["editorial","writing","timeline","digital"]);
  if ("response" in authorization) return authorization.response;
  if (!canManageEditorial(authorization.appRole, authorization.roleMetiers)) {
    return NextResponse.json({ error: "L’indexation des archives est réservée aux responsables éditoriaux." }, { status: 403 });
  }
  let body: unknown;
  try { body = await request.json(); } catch {
    return NextResponse.json({ error: "Le contenu de la requête est invalide." }, { status: 400 });
  }
  if (
    !isRecord(body) ||
    Object.keys(body).some((key) => !["eventId", "subjectId", "publicationId", "title", "summary", "format", "country", "people", "topics", "rights", "storageUrl", "originalDate"].includes(key)) ||
    (body.eventId !== undefined && body.eventId !== null && (typeof body.eventId !== "string" || !UUID.test(body.eventId))) ||
    (body.subjectId !== undefined && body.subjectId !== null && (typeof body.subjectId !== "string" || !UUID.test(body.subjectId))) ||
    (body.publicationId !== undefined && body.publicationId !== null && (typeof body.publicationId !== "string" || !UUID.test(body.publicationId))) ||
    (!body.eventId && !body.subjectId && !body.publicationId) ||
    typeof body.title !== "string" || !body.title.trim() || body.title.trim().length > 240 ||
    (body.summary !== undefined && (typeof body.summary !== "string" || body.summary.length > 4000)) ||
    (body.format !== undefined && (typeof body.format !== "string" || body.format.length > 100)) ||
    (body.country !== undefined && (typeof body.country !== "string" || body.country.length > 100)) ||
    (body.people !== undefined && stringList(body.people, 100, 180) === null) ||
    (body.topics !== undefined && stringList(body.topics, 100, 100) === null) ||
    (body.rights !== undefined && (typeof body.rights !== "string" || body.rights.length > 2000)) ||
    (body.storageUrl !== undefined && (typeof body.storageUrl !== "string" || body.storageUrl.length > 2048 || !validUrl(body.storageUrl))) ||
    (body.originalDate !== undefined && body.originalDate !== null && (typeof body.originalDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(body.originalDate) || !Number.isFinite(Date.parse(`${body.originalDate}T00:00:00.000Z`))))
  ) {
    return NextResponse.json({ error: "Les métadonnées d’archive sont invalides." }, { status: 400 });
  }

  const referenceChecks = await Promise.all([
    typeof body.eventId === "string"
      ? authorization.client.from("editorial_events").select("id").eq("id", body.eventId).is("archived_at", null).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    typeof body.subjectId === "string"
      ? authorization.client.from("production_subjects").select("id").eq("id", body.subjectId).is("archived_at", null).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    typeof body.publicationId === "string"
      ? authorization.client.from("editorial_publications").select("id").eq("id", body.publicationId).is("archived_at", null).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);
  const referenceError = referenceChecks.find((result) => result.error)?.error;
  if (referenceError) return NextResponse.json({ error: referenceError.message }, { status: 500 });
  if (referenceChecks.some((result,index) => [body.eventId,body.subjectId,body.publicationId][index] && !result.data)) {
    return NextResponse.json({ error: "Un contenu associé à cette archive est introuvable." }, { status: 404 });
  }

  const { data, error } = await authorization.client
    .from("editorial_archives")
    .insert({
      event_id: typeof body.eventId === "string" ? body.eventId : null,
      subject_id: typeof body.subjectId === "string" ? body.subjectId : null,
      publication_id: typeof body.publicationId === "string" ? body.publicationId : null,
      title: body.title.trim(),
      summary: typeof body.summary === "string" ? body.summary.trim() : "",
      format: typeof body.format === "string" ? body.format.trim() : "",
      country: typeof body.country === "string" ? body.country.trim() : "",
      people: body.people === undefined ? [] : stringList(body.people, 100, 180),
      topics: body.topics === undefined ? [] : stringList(body.topics, 100, 100),
      rights: typeof body.rights === "string" ? body.rights.trim() : "",
      storage_url: typeof body.storageUrl === "string" ? body.storageUrl.trim() : "",
      original_date: typeof body.originalDate === "string" ? body.originalDate : null,
      indexed_by: authorization.userId,
      created_by: authorization.userId,
    })
    .select("id, event_id, subject_id, publication_id, title, summary, format, country, people, topics, rights, storage_url, original_date, metadata, indexed_by, created_at")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ archive: data }, { status: 201 });
}
