"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { KpiCard } from "@/components/kpi-card";
import { PageHeader } from "@/components/page-header";
import { authenticatedRequest } from "@/lib/api-client";
import { workDay } from "@/lib/newsroom";
import { useNewsroomRealtime } from "@/lib/use-newsroom-realtime";

type Conductor = {
  id: string;
  name: string;
  air_date: string;
  presenter_id: string;
  updated_at: string;
};

type Subject = {
  id: string;
  conductor_id: string;
  title: string;
  angle: string;
  show_name: string;
  subject_type: string;
  workflow_state: string;
  broadcast_at: string | null;
  duration_seconds: number;
  guest_names: string[];
  script: string;
  presenter_ready: boolean;
  position: number;
  live_state: string;
  actual_started_at: string | null;
  actual_ended_at: string | null;
  actual_duration_seconds: number | null;
  updated_at: string;
};

type Guest = {
  id: string;
  name: string;
  show_name: string;
  air_date: string;
  stage: string;
};

type PresenterData = {
  conductors: Conductor[];
  subjects: Subject[];
  guests: Guest[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isConductor(value: unknown): value is Conductor {
  return isRecord(value) && typeof value.id === "string" && typeof value.name === "string" &&
    typeof value.air_date === "string" && typeof value.presenter_id === "string" &&
    typeof value.updated_at === "string";
}

function isSubject(value: unknown): value is Subject {
  return isRecord(value) && typeof value.id === "string" && typeof value.conductor_id === "string" &&
    typeof value.title === "string" && typeof value.angle === "string" &&
    typeof value.show_name === "string" && typeof value.subject_type === "string" &&
    typeof value.workflow_state === "string" &&
    (typeof value.broadcast_at === "string" || value.broadcast_at === null) &&
    typeof value.duration_seconds === "number" && Array.isArray(value.guest_names) &&
    value.guest_names.every((guest) => typeof guest === "string") &&
    typeof value.script === "string" && typeof value.presenter_ready === "boolean" &&
    typeof value.position === "number" && typeof value.live_state === "string" &&
    (typeof value.actual_started_at === "string" || value.actual_started_at === null) &&
    (typeof value.actual_ended_at === "string" || value.actual_ended_at === null) &&
    (typeof value.actual_duration_seconds === "number" || value.actual_duration_seconds === null) &&
    typeof value.updated_at === "string";
}

function isGuest(value: unknown): value is Guest {
  return isRecord(value) && typeof value.id === "string" && typeof value.name === "string" &&
    typeof value.show_name === "string" && typeof value.air_date === "string" &&
    typeof value.stage === "string";
}

function parseData(value: unknown): PresenterData {
  if (
    !isRecord(value) ||
    !Array.isArray(value.conductors) ||
    !value.conductors.every(isConductor) ||
    !Array.isArray(value.subjects) ||
    !value.subjects.every(isSubject) ||
    !Array.isArray(value.guests) ||
    !value.guests.every(isGuest)
  ) {
    throw new Error("Les données de préparation reçues sont invalides.");
  }
  return {
    conductors: value.conductors,
    subjects: value.subjects,
    guests: value.guests,
  };
}

const lockedStates = new Set(["validation", "livre", "diffuse"]);
const finalLiveStates = new Set(["termine", "saute"]);
const guestStageLabels: Record<string, string> = {
  invite_sent: "Invitation envoyée",
  confirmed: "Confirmé",
  qr_issued: "QR généré",
  en_route: "En route",
  arrived: "Arrivé",
  makeup_1: "Maquillage",
  makeup_2: "Maquillage",
  ready: "Prêt",
  on_stage: "Sur plateau",
  finished: "Terminé",
};

function formatDate(value: string) {
  return new Intl.DateTimeFormat("fr-FR", { dateStyle: "full" }).format(new Date(`${value}T12:00:00`));
}

function formatDuration(seconds: number) {
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}

function matchingGuests(conductor: Conductor, subjects: Subject[], guests: Guest[]) {
  const showNames = new Set([
    conductor.name,
    ...subjects.map((subject) => subject.show_name).filter(Boolean),
  ]);
  return guests.filter((guest) => guest.air_date === conductor.air_date && showNames.has(guest.show_name));
}

export function PresenterDashboard() {
  const [data, setData] = useState<PresenterData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [antennaConductorId, setAntennaConductorId] = useState<string | null>(null);
  const [antennaInitialized, setAntennaInitialized] = useState(false);
  const [textScale, setTextScale] = useState(1);
  const [clock, setClock] = useState(Date.now());
  const today = useMemo(() => workDay(), []);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const payload = await authenticatedRequest("/api/production/presenter/overview");
      const parsed = parseData(payload);
      setData(parsed);
      setDrafts((current) => Object.fromEntries(
        parsed.subjects.map((subject) => [
          subject.id,
          current[subject.id] ?? subject.script,
        ]),
      ));
    } catch (cause) {
      setData(null);
      setError(cause instanceof Error ? cause.message : "Impossible de charger votre espace antenne.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);
  useNewsroomRealtime(() => { void refresh(); }, ["production_conductors", "production_subjects", "production_guests"]);
  useEffect(() => {
    if (!antennaConductorId) return;
    const timer = window.setInterval(() => setClock(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [antennaConductorId]);

  const conductors = useMemo(() => data?.conductors ?? [], [data?.conductors]);
  const subjects = data?.subjects ?? [];
  const guests = data?.guests ?? [];
  useEffect(() => {
    if (!data || antennaInitialized) return;
    const requestedId = new URLSearchParams(window.location.search).get("conductor");
    if (requestedId) {
      if (data.conductors.some((conductor) => conductor.id === requestedId)) {
        setAntennaConductorId(requestedId);
      } else {
        setError("Cette émission n’existe pas ou ne vous est pas affectée.");
      }
    } else if (window.location.pathname === "/production/antenne") {
      const conductor = data.conductors.find((entry) => entry.air_date >= today) ?? data.conductors[0];
      if (conductor) setAntennaConductorId(conductor.id);
    }
    setAntennaInitialized(true);
  }, [antennaInitialized, data, today]);
  const upcoming = useMemo(
    () => conductors.filter((conductor) => conductor.air_date >= today)
      .sort((left, right) => left.air_date.localeCompare(right.air_date)),
    [conductors, today],
  );
  const history = conductors.filter((conductor) => conductor.air_date < today);
  const prepNeeded = subjects.filter((subject) => {
    const conductor = conductors.find((entry) => entry.id === subject.conductor_id);
    return conductor && conductor.air_date >= today &&
      (!subject.script.trim() || !subject.presenter_ready);
  });
  const confirmedGuests = upcoming.reduce((total, conductor) => {
    const episodeSubjects = subjects.filter((subject) => subject.conductor_id === conductor.id);
    return total + matchingGuests(conductor, episodeSubjects, guests)
      .filter((guest) => guest.stage !== "invite_sent").length;
  }, 0);
  const availableRundowns = upcoming.filter((conductor) =>
    subjects.some((subject) => subject.conductor_id === conductor.id),
  ).length;

  const saveScript = async (subject: Subject) => {
    const script = drafts[subject.id] ?? subject.script;
    setSavingId(subject.id);
    setError(null);
    setNotice(null);
    try {
      await authenticatedRequest(`/api/production/subjects/${encodeURIComponent(subject.id)}`, {
        method: "PATCH",
        body: JSON.stringify({ script }),
      });
      setNotice(`Script enregistré : ${subject.title}`);
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Impossible d’enregistrer ce script.");
    } finally {
      setSavingId(null);
    }
  };

  const activeAntennaConductor = conductors.find((conductor) => conductor.id === antennaConductorId) ?? null;
  const antennaSubjects = activeAntennaConductor
    ? subjects.filter((subject) => subject.conductor_id === activeAntennaConductor.id)
      .sort((left, right) => left.position - right.position)
    : [];
  const liveSubject = antennaSubjects.find((subject) => subject.live_state === "antenne") ?? null;
  const liveIndex = liveSubject ? antennaSubjects.findIndex((subject) => subject.id === liveSubject.id) : -1;
  const nextSubject = liveIndex >= 0
    ? antennaSubjects.slice(liveIndex + 1).find((subject) => !finalLiveStates.has(subject.live_state)) ?? null
    : antennaSubjects.find((subject) => !finalLiveStates.has(subject.live_state)) ?? null;
  const elapsedSeconds = liveSubject?.actual_started_at
    ? Math.max(0, Math.floor((clock - Date.parse(liveSubject.actual_started_at)) / 1000))
    : liveSubject?.actual_duration_seconds ?? 0;
  const remainingSeconds = liveSubject
    ? Math.max(0, liveSubject.duration_seconds - elapsedSeconds)
    : null;

  return (
    <>
      <PageHeader
        eyebrow="TV+A OS · Espace présentation & antenne"
        title="Mes émissions"
        description="Préparez vos interventions et consultez les conducteurs qui vous sont affectés."
        actions={
          <div className="flex flex-wrap gap-2">
            <Link href="/production/presentateur" className="inline-flex min-h-11 items-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-bold text-navy hover:bg-slate-50">
              Conducteurs
            </Link>
            <button type="button" onClick={() => void refresh()} disabled={loading} className="min-h-11 rounded-xl bg-navy px-4 text-sm font-bold text-white disabled:opacity-50">
              {loading ? "Actualisation…" : "Actualiser"}
            </button>
          </div>
        }
      />
      <main className="space-y-6 p-4 sm:p-6 lg:p-8">
        {error && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"><span>{error}</span><button type="button" onClick={() => void refresh()} className="min-h-10 rounded-lg border border-red-300 bg-white px-3 font-semibold">Réessayer</button></div>}
        {notice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">{notice}</p>}

        <section aria-label="Mes indicateurs" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <KpiCard label="Émissions à venir" value={loading ? "…" : data ? upcoming.length : "—"} hint="Conducteurs qui vous sont affectés" />
          <KpiCard label="Conducteurs disponibles" value={loading ? "…" : data ? availableRundowns : "—"} hint="Avec au moins une séquence enregistrée" />
          <KpiCard label="Invités confirmés" value={loading ? "…" : data ? confirmedGuests : "—"} hint="Selon le suivi existant des invitations" />
          <KpiCard label="Préparations à terminer" value={loading ? "…" : data ? prepNeeded.length : "—"} hint="Script absent ou préparation plateau non confirmée" tone={data && prepNeeded.length ? "alerte" : "default"} />
        </section>

        {!loading && data && conductors.length === 0 && (
          <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
            <h2 className="font-bold text-amber-950">Aucune émission ne vous est affectée</h2>
            <p className="mt-1 text-sm text-amber-900">Demandez à la direction éditoriale de vous affecter au conducteur concerné. Les émissions d’autres présentateurs ne sont pas affichées.</p>
          </section>
        )}

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-end justify-between gap-3 border-b border-slate-100 p-4 sm:p-5">
            <div>
              <h2 className="font-bold text-navy">Ma prochaine émission</h2>
              <p className="mt-1 text-sm text-slate-500">Programmation et préparation enregistrées dans TV+A OS.</p>
            </div>
            <Link href="/production/conducteurs" className="inline-flex min-h-10 items-center rounded-lg px-3 text-sm font-semibold text-blue-700 hover:bg-blue-50">Voir les conducteurs →</Link>
          </div>
          {loading ? <p role="status" className="p-8 text-center text-sm text-slate-500">Chargement de vos émissions…</p> : upcoming.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">Aucune émission à venir enregistrée pour votre compte.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {upcoming.slice(0, 6).map((conductor) => {
                const episodeSubjects = subjects.filter((subject) => subject.conductor_id === conductor.id)
                  .sort((left, right) => left.position - right.position);
                const episodeGuests = matchingGuests(conductor, episodeSubjects, guests);
                const incomplete = episodeSubjects.filter((subject) => !subject.script.trim() || !subject.presenter_ready).length;
                const active = episodeSubjects.find((subject) => subject.live_state === "antenne");
                return (
                  <li key={conductor.id} className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:px-5">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold uppercase tracking-wide text-blue-700">{formatDate(conductor.air_date)}</p>
                      <h3 className="mt-1 text-lg font-bold text-navy">{conductor.name}</h3>
                      <p className="mt-1 text-sm text-slate-600">{episodeSubjects.length} séquence(s) · {episodeGuests.length} invité(s) suivis</p>
                      <p className={`mt-1 text-xs font-semibold ${incomplete ? "text-amber-800" : "text-emerald-700"}`}>
                        {active ? "Antenne en cours" : !episodeSubjects.length ? "Conducteur sans séquences" : incomplete ? `${incomplete} préparation(s) à terminer` : "Préparation enregistrée"}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Link href={`/production/antenne?conductor=${encodeURIComponent(conductor.id)}`} className="min-h-11 inline-flex items-center rounded-lg bg-navy px-4 text-sm font-semibold text-white">{active ? "Ouvrir mode antenne" : "Mode antenne"}</Link>
                      <Link href={`/production/presentateur?conductor=${encodeURIComponent(conductor.id)}`} className="min-h-11 inline-flex items-center rounded-lg border border-slate-300 px-4 text-sm font-semibold text-navy hover:bg-slate-50">Préparer</Link>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {data && conductors.length > 0 && (
          <section className="grid gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(280px,1fr)]">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h2 className="font-bold text-navy">Scripts et lancements</h2>
                  <p className="mt-1 text-sm text-slate-500">Les scripts validés ou en validation sont verrouillés ici.</p>
                </div>
                <Link href="/production/presentateur" className="text-sm font-semibold text-blue-700 hover:underline">Vue complète →</Link>
              </div>
              {subjects.length === 0 ? <p className="text-sm text-slate-500">Aucune séquence enregistrée pour vos émissions.</p> : (
                <div className="space-y-4">
                  {subjects.filter((subject) => {
                    const conductor = conductors.find((entry) => entry.id === subject.conductor_id);
                    return conductor && conductor.air_date >= today;
                  }).slice(0, 6).map((subject) => {
                    const conductor = conductors.find((entry) => entry.id === subject.conductor_id);
                    const locked = subject.presenter_ready || lockedStates.has(subject.workflow_state);
                    return (
                      <article key={subject.id} className="rounded-xl border border-slate-200 p-4">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <h3 className="font-semibold text-navy">{subject.title}</h3>
                            <p className="mt-1 text-xs text-slate-500">{conductor?.name} · {conductor ? formatDate(conductor.air_date) : ""} · {formatDuration(subject.duration_seconds)}</p>
                          </div>
                          <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${locked ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-900"}`}>{locked ? "Lecture seule" : "Brouillon modifiable"}</span>
                        </div>
                        {subject.angle && <p className="mt-2 text-sm text-slate-600">Angle · {subject.angle}</p>}
                        {locked ? (
                          <p className="mt-3 whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-sm leading-6 text-slate-800">{subject.script || "Aucun texte enregistré."}</p>
                        ) : (
                          <div className="mt-3 space-y-2">
                            <textarea
                              aria-label={`Script de ${subject.title}`}
                              rows={5}
                              maxLength={12000}
                              value={drafts[subject.id] ?? subject.script}
                              onChange={(event) => setDrafts((current) => ({ ...current, [subject.id]: event.target.value }))}
                              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm leading-6"
                              placeholder="Préparer le lancement, les transitions et les relances."
                            />
                            <div className="flex justify-end">
                              <button type="button" disabled={savingId === subject.id || (drafts[subject.id] ?? subject.script) === subject.script} onClick={() => void saveScript(subject)} className="min-h-10 rounded-lg bg-navy px-4 text-sm font-semibold text-white disabled:opacity-50">
                                {savingId === subject.id ? "Enregistrement…" : "Enregistrer le script"}
                              </button>
                            </div>
                          </div>
                        )}
                        {subject.guest_names.length > 0 && <p className="mt-2 text-xs text-slate-500">Intervenants prévus · {subject.guest_names.join(", ")}</p>}
                      </article>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="space-y-6">
              <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
                <h2 className="font-bold text-navy">Invités et interviews</h2>
                <p className="mt-1 text-sm text-slate-500">Fiches correspondant à vos émissions. Les coordonnées privées ne sont pas exposées ici.</p>
                {upcoming.length === 0 ? <p className="mt-4 text-sm text-slate-500">Aucun invité rattaché à une émission à venir.</p> : (
                  <ul className="mt-4 space-y-3">
                    {upcoming.flatMap((conductor) => {
                      const episodeSubjects = subjects.filter((subject) => subject.conductor_id === conductor.id);
                      return matchingGuests(conductor, episodeSubjects, guests).map((guest) => (
                        <li key={guest.id} className="rounded-lg bg-slate-50 p-3">
                          <p className="font-semibold text-navy">{guest.name}</p>
                          <p className="mt-1 text-xs text-slate-600">{conductor.name} · {formatDate(conductor.air_date)}</p>
                          <span className="mt-2 inline-flex rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-800">{guestStageLabels[guest.stage] ?? guest.stage}</span>
                        </li>
                      ));
                    })}
                    {!upcoming.some((conductor) => matchingGuests(conductor, subjects.filter((subject) => subject.conductor_id === conductor.id), guests).length) && <li className="text-sm text-slate-500">Aucun invité associé à vos émissions à venir.</li>}
                  </ul>
                )}
              </section>

              {history.length > 0 && (
                <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
                  <h2 className="font-bold text-navy">Émissions précédentes</h2>
                  <ul className="mt-3 space-y-2">
                    {history.slice(-5).reverse().map((conductor) => (
                      <li key={conductor.id} className="flex items-center justify-between gap-3 rounded-lg bg-slate-50 p-3">
                        <span className="min-w-0"><span className="block truncate text-sm font-semibold text-navy">{conductor.name}</span><span className="text-xs text-slate-500">{formatDate(conductor.air_date)}</span></span>
                        <Link href={`/production/presentateur?conductor=${encodeURIComponent(conductor.id)}`} className="shrink-0 text-xs font-semibold text-blue-700 hover:underline">Archive</Link>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          </section>
        )}

        <aside className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
          <h2 className="font-semibold text-navy">Préparation et direct</h2>
          <p className="mt-1">Les conducteurs et scripts utilisent les données partagées de production. Les changements de régie arrivent par actualisation des données; les commandes de direct restent réservées à la réalisation. Les versions validées ne peuvent pas être modifiées depuis cet espace.</p>
        </aside>
      </main>

      {activeAntennaConductor && (
        <div role="dialog" aria-modal="true" aria-label="Mode antenne" className="fixed inset-0 z-[70] flex flex-col overflow-y-auto bg-slate-950 text-white">
          <header className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-3 border-b border-white/15 bg-slate-950/95 px-4 py-3 backdrop-blur sm:px-8">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-blue-300">TV+A OS · Mode antenne</p>
              <h1 className="mt-1 text-lg font-bold sm:text-xl">{activeAntennaConductor.name} · {formatDate(activeAntennaConductor.air_date)}</h1>
            </div>
            <div className="flex items-center gap-2">
              <button type="button" aria-label="Réduire le texte" onClick={() => setTextScale((value) => Math.max(0.8, value - 0.1))} className="min-h-11 min-w-11 rounded-lg border border-white/25 text-lg font-bold">A−</button>
              <button type="button" aria-label="Agrandir le texte" onClick={() => setTextScale((value) => Math.min(1.6, value + 0.1))} className="min-h-11 min-w-11 rounded-lg border border-white/25 text-lg font-bold">A+</button>
              <button type="button" onClick={() => setAntennaConductorId(null)} className="min-h-11 rounded-lg bg-white px-4 text-sm font-bold text-slate-950">Fermer</button>
            </div>
          </header>
          <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 p-4 sm:p-8">
            {liveSubject ? (
              <section className="rounded-2xl border border-red-400/50 bg-red-950/35 p-5 sm:p-8">
                <p className="text-sm font-bold uppercase tracking-widest text-red-300">Séquence réellement à l’antenne · {liveSubject.position + 1}</p>
                <h2 className="mt-3 text-3xl font-black sm:text-5xl">{liveSubject.title}</h2>
                <div className="mt-5 grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl bg-black/30 p-4"><p className="text-xs uppercase tracking-wide text-slate-300">Temps écoulé</p><p className="mt-1 font-mono text-3xl font-bold tabular-nums">{formatDuration(elapsedSeconds)}</p></div>
                  <div className="rounded-xl bg-black/30 p-4"><p className="text-xs uppercase tracking-wide text-slate-300">Temps restant prévu</p><p className="mt-1 font-mono text-3xl font-bold tabular-nums">{formatDuration(remainingSeconds ?? 0)}</p></div>
                </div>
                <h3 className="mt-7 text-sm font-bold uppercase tracking-widest text-blue-200">Texte du présentateur</h3>
                <p style={{ fontSize: `${1.6 * textScale}rem` }} className="mt-3 whitespace-pre-wrap leading-relaxed">{liveSubject.script || "Aucun script enregistré pour cette séquence."}</p>
              </section>
            ) : (
              <section className="rounded-2xl border border-amber-300/40 bg-amber-950/25 p-5 sm:p-8">
                <p className="text-sm font-bold uppercase tracking-widest text-amber-200">Aucune séquence indiquée à l’antenne</p>
                <p className="mt-2 text-slate-200">L’état affiché reflète la dernière information enregistrée par la régie. Ce tableau de bord ne démarre pas le direct.</p>
              </section>
            )}
            {nextSubject && (
              <section className="rounded-2xl border border-white/15 bg-white/5 p-5 sm:p-8">
                <p className="text-sm font-bold uppercase tracking-widest text-blue-200">{liveSubject ? "Prochaine séquence" : "Séquence à venir"}</p>
                <h2 className="mt-2 text-2xl font-bold sm:text-3xl">{nextSubject.title}</h2>
                <p className="mt-2 text-sm text-slate-300">Durée prévue · {formatDuration(nextSubject.duration_seconds)}</p>
                {nextSubject.script && <p style={{ fontSize: `${1.35 * textScale}rem` }} className="mt-5 whitespace-pre-wrap leading-relaxed text-slate-100">{nextSubject.script}</p>}
              </section>
            )}
            <p className="mt-auto text-xs text-slate-400">Chronométrage calculé à partir de l’heure de démarrage enregistrée par la régie. Cette vue n’expose aucune commande technique.</p>
          </main>
        </div>
      )}
    </>
  );
}