import { NextResponse } from "next/server";
import { authorizeProduction } from "@/lib/admin-api";

const SUBJECT_TYPES_WITH_REPORTER = new Set(["reportage", "interview", "duplex"]);
const CONFIRMED_GUEST_STAGES = new Set([
  "confirmed", "qr_issued", "en_route", "arrived", "makeup_1", "makeup_2", "ready", "on_stage", "finished",
]);

function isIsoDate(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(`${value}T00:00:00.000Z`)) &&
    new Date(`${value}T00:00:00.000Z`).toISOString().slice(0, 10) === value;
}

function normalizedName(value: string) {
  return value.trim().toLocaleLowerCase("fr");
}

export async function GET(request: Request) {
  const authorization = await authorizeProduction(request, "writing");
  if ("response" in authorization) return authorization.response;

  const url = new URL(request.url);
  const date = url.searchParams.get("date") ?? new Date().toISOString().slice(0, 10);
  if (!isIsoDate(date)) {
    return NextResponse.json({ error: "La date demandée est invalide." }, { status: 400 });
  }

  const [conductorsResult, guestsResult, alertsResult] = await Promise.all([
    authorization.client
      .from("production_conductors")
      .select("id, name, air_date")
      .eq("air_date", date)
      .is("archived_at", null)
      .order("name")
      .limit(250),
    authorization.client
      .from("production_guests")
      .select("name, show_name, stage")
      .eq("air_date", date)
      .is("archived_at", null),
    authorization.client
      .from("production_alerts")
      .select("id, title, detail, severity, created_at")
      .eq("status", "active")
      .order("created_at", { ascending: false })
      .limit(20),
  ]);
  const firstError = conductorsResult.error ?? guestsResult.error ?? alertsResult.error;
  if (firstError) return NextResponse.json({ error: firstError.message }, { status: 500 });

  const conductors = conductorsResult.data ?? [];
  const conductorIds = conductors.map((conductor) => conductor.id);
  const subjectsResult = conductorIds.length
    ? await authorization.client
        .from("production_subjects")
        .select("id, conductor_id, title, show_name, subject_type, workflow_state, duration_seconds, jri_id, script, presenter_ready, guest_names, position")
        .in("conductor_id", conductorIds)
        .is("archived_at", null)
        .order("position")
    : { data: [], error: null };
  if (subjectsResult.error) {
    return NextResponse.json({ error: subjectsResult.error.message }, { status: 500 });
  }

  const subjects = subjectsResult.data ?? [];
  const reporterIds = Array.from(new Set(
    subjects.flatMap((subject) => subject.jri_id ? [subject.jri_id] : []),
  ));
  const profilesResult = reporterIds.length
    ? await authorization.client.from("profiles").select("id, nom").in("id", reporterIds)
    : { data: [], error: null };
  if (profilesResult.error) {
    return NextResponse.json({ error: profilesResult.error.message }, { status: 500 });
  }
  const reporterNames = new Map(
    ((profilesResult.data ?? []) as { id: string; nom: string }[]).map((profile) => [profile.id, profile.nom]),
  );
  const guestsByShow = new Map<string, { name: string; stage: string }[]>();
  for (const guest of guestsResult.data ?? []) {
    const key = normalizedName(guest.show_name);
    const entries = guestsByShow.get(key) ?? [];
    entries.push({ name: guest.name, stage: guest.stage });
    guestsByShow.set(key, entries);
  }
  const subjectsByConductor = new Map<string, typeof subjects>();
  for (const subject of subjects) {
    const entries = subjectsByConductor.get(subject.conductor_id) ?? [];
    entries.push(subject);
    subjectsByConductor.set(subject.conductor_id, entries);
  }

  const editions = conductors.map((conductor) => {
    const rows = subjectsByConductor.get(conductor.id) ?? [];
    const hasSequences = rows.length > 0;
    const missingScripts = rows.filter((subject) => !subject.script.trim() || !subject.presenter_ready).length;
    const unvalidatedSubjects = rows.filter(
      (subject) => subject.workflow_state !== "livre" && subject.workflow_state !== "diffuse",
    ).length;
    const missingDurations = rows.filter((subject) => subject.duration_seconds <= 0).length;
    const missingReporters = rows.filter(
      (subject) => SUBJECT_TYPES_WITH_REPORTER.has(subject.subject_type) && !subject.jri_id,
    );
    const requiredGuests = rows.flatMap((subject) =>
      (Array.isArray(subject.guest_names) ? subject.guest_names : [])
        .filter((name: unknown): name is string => typeof name === "string")
        .map((name) => ({ name, show: subject.show_name || conductor.name })),
    );
    const missingGuests = requiredGuests.filter(({ name, show }) => {
      const candidates = guestsByShow.get(normalizedName(show)) ?? [];
      const guest = candidates.find((candidate) => normalizedName(candidate.name) === normalizedName(name));
      return !guest || !CONFIRMED_GUEST_STAGES.has(guest.stage);
    });
    const totalDurationSeconds = rows.reduce((total, subject) => total + subject.duration_seconds, 0);

    const checks = [
      { key: "rundown", label: "Conducteur enregistré et complet", status: hasSequences ? "ready" : "pending", detail: hasSequences ? `${rows.length} séquence(s) ordonnée(s)` : "Ajouter les séquences de l’édition." },
      { key: "editorial", label: "Sujets éditorialement validés", status: hasSequences && unvalidatedSubjects === 0 ? "ready" : "pending", detail: hasSequences && unvalidatedSubjects === 0 ? "Tous les sujets sont livrés ou diffusés." : `${unvalidatedSubjects} sujet(s) restent à valider ou livrer.` },
      { key: "scripts", label: "Scripts et lancements disponibles", status: hasSequences && missingScripts === 0 ? "ready" : "pending", detail: hasSequences && missingScripts === 0 ? "Scripts renseignés et préparation présentateur confirmée." : `${missingScripts} script(s) ou préparation(s) présentateur à compléter.` },
      { key: "media", label: "Fichiers vidéo et audio accessibles", status: "untracked", detail: "La disponibilité des fichiers n’est pas reliée aux séquences dans le système actuel." },
      { key: "durations", label: "Durées définies", status: hasSequences && missingDurations === 0 ? "ready" : "pending", detail: hasSequences && missingDurations === 0 ? `Durée cumulée enregistrée : ${totalDurationSeconds} seconde(s).` : `${missingDurations} séquence(s) sans durée définie.` },
      { key: "guests", label: "Invités et duplex confirmés si prévus", status: missingGuests.length === 0 ? "ready" : "pending", detail: missingGuests.length ? `${missingGuests.length} invité(s) cité(s) dans le conducteur sans confirmation correspondante.` : "Aucun invité en attente de confirmation." },
      { key: "control-room", label: "Régie informée de la version applicable", status: "untracked", detail: "L’envoi et l’accusé de réception de la régie ne sont pas suivis dans le système actuel." },
    ] as const;
    const blockers = [
      ...missingReporters.map((subject) => ({ subject: subject.title, detail: "Journaliste non affecté." })),
      ...missingGuests.map(({ name }) => ({ subject: name, detail: "Invité à confirmer dans le suivi des intervenants." })),
    ];

    return {
      id: conductor.id,
      name: conductor.name,
      air_date: conductor.air_date,
      subjectsCount: rows.length,
      montageCount: rows.filter((subject) => subject.workflow_state === "montage").length,
      totalDurationSeconds,
      ready: checks.every((check) => check.status === "ready"),
      missingCount: checks.filter((check) => check.status === "pending").length + blockers.length,
      untrackedCount: checks.filter((check) => check.status === "untracked").length,
      checks,
      blockers,
      subjects: rows.map((subject) => ({
        id: subject.id,
        title: subject.title,
        show_name: subject.show_name,
        subject_type: subject.subject_type,
        workflow_state: subject.workflow_state,
        duration_seconds: subject.duration_seconds,
        jri_name: subject.jri_id ? reporterNames.get(subject.jri_id) ?? null : null,
        position: subject.position,
      })),
    };
  });

  return NextResponse.json({
    date,
    editions,
    alerts: alertsResult.data ?? [],
    summary: {
      editionsCount: editions.length,
      subjectsCount: subjects.length,
      montageCount: subjects.filter((subject) => subject.workflow_state === "montage").length,
      missingCount: editions.reduce((total, edition) => total + edition.missingCount, 0),
      readyCount: editions.filter((edition) => edition.ready).length,
    },
  }, { headers: { "Cache-Control": "private, no-store" } });
}
