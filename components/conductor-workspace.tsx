"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { KpiCard } from "@/components/kpi-card";
import { PageHeader } from "@/components/page-header";
import { authenticatedRequest } from "@/lib/api-client";
import {
  isSubjectType,
  isSubjectWorkflow,
  SUBJECT_TYPES,
  SUBJECT_WORKFLOW,
  type SubjectType,
  type SubjectWorkflow,
} from "@/lib/production";
import { useTeamStore } from "@/lib/store";

type Conductor = {
  id: string;
  name: string;
  air_date: string;
  created_at: string;
  updated_at: string;
};

type Journalist = { id: string; nom: string };

type Subject = {
  id: string;
  conductor_id: string;
  title: string;
  angle: string;
  show_name: string;
  subject_type: SubjectType;
  jri_id: string | null;
  jri_name: string | null;
  workflow_state: SubjectWorkflow;
  delivered_at: string | null;
  broadcast_at: string | null;
  duration_seconds: number;
  guest_names: string[];
  script: string;
  studio_notes: string;
  presenter_ready: boolean;
  position: number;
  created_at: string;
  updated_at: string;
};

type SubjectForm = {
  title: string;
  angle: string;
  showName: string;
  subjectType: SubjectType;
  jriId: string;
  durationSeconds: string;
  guestNames: string;
  script: string;
  studioNotes: string;
};

type WorkspaceMode = "writing" | "timeline" | "presenter";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isConductor(value: unknown): value is Conductor {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.name === "string" &&
    typeof value.air_date === "string" &&
    typeof value.created_at === "string" &&
    typeof value.updated_at === "string"
  );
}

function isJournalistRecord(value: unknown): value is Journalist {
  return isRecord(value) && typeof value.id === "string" && typeof value.nom === "string";
}

function isSubject(value: unknown): value is Subject {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.conductor_id === "string" &&
    typeof value.title === "string" &&
    typeof value.angle === "string" &&
    typeof value.show_name === "string" &&
    isSubjectType(value.subject_type) &&
    (typeof value.jri_id === "string" || value.jri_id === null) &&
    (typeof value.jri_name === "string" || value.jri_name === null) &&
    isSubjectWorkflow(value.workflow_state) &&
    (typeof value.delivered_at === "string" || value.delivered_at === null) &&
    (typeof value.broadcast_at === "string" || value.broadcast_at === null) &&
    typeof value.duration_seconds === "number" &&
    Array.isArray(value.guest_names) &&
    value.guest_names.every((guest) => typeof guest === "string") &&
    typeof value.script === "string" &&
    typeof value.studio_notes === "string" &&
    typeof value.presenter_ready === "boolean" &&
    typeof value.position === "number" &&
    typeof value.created_at === "string" &&
    typeof value.updated_at === "string"
  );
}

function emptySubject(): SubjectForm {
  return {
    title: "",
    angle: "",
    showName: "",
    subjectType: "reportage",
    jriId: "",
    durationSeconds: "180",
    guestNames: "",
    script: "",
    studioNotes: "",
  };
}

function formatTime(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function formatDateTime(value: string | null) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("fr-FR", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(value));
}

function toLocalDateTime(value: string | null) {
  if (!value) return "";
  const date = new Date(value);
  const pad = (part: number) => String(part).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

const workflowButtonStyle = (active: boolean) =>
  `min-w-20 rounded-lg px-2 py-2 text-[10px] font-semibold leading-tight transition ${
    active
      ? "bg-navy text-white shadow-sm"
      : "border border-slate-200 bg-white text-slate-500 hover:border-blue-300 hover:text-navy"
  }`;

export function ConductorWorkspace({ mode }: { mode: WorkspaceMode }) {
  const appRole = useTeamStore((state) => state.appRole);
  const roleMetier = useTeamStore((state) => state.roleMetier);
  const canEdit =
    appRole === "admin" ||
    roleMetier === "directeur_information" ||
    roleMetier === "redacteur_en_chef";
  const isJournalist = roleMetier === "journaliste" && appRole !== "admin";
  const [conductors, setConductors] = useState<Conductor[]>([]);
  const [journalists, setJournalists] = useState<Journalist[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [conductorName, setConductorName] = useState("");
  const [conductorDate, setConductorDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [form, setForm] = useState<SubjectForm>(emptySubject);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const selectedConductor = conductors.find((conductor) => conductor.id === selectedId) ?? null;

  const loadConductors = useCallback(async () => {
    setError(null);
    try {
      const payload = await authenticatedRequest("/api/production/conductors");
      if (!isRecord(payload) || !Array.isArray(payload.conductors) || !payload.conductors.every(isConductor)) {
        throw new Error("La liste des conducteurs reçue est invalide.");
      }
      const list = payload.conductors as Conductor[];
      setConductors(list);
      setSelectedId((current) => current || list[0]?.id || "");
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Impossible de charger les conducteurs.");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadJournalists = useCallback(async () => {
    if (mode !== "writing") return;
    try {
      const payload = await authenticatedRequest("/api/production/journalists");
      if (!isRecord(payload) || !Array.isArray(payload.journalists) || !payload.journalists.every(isJournalistRecord)) {
        throw new Error("La liste des JRI reçue est invalide.");
      }
      setJournalists(payload.journalists as Journalist[]);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Impossible de charger les JRI.");
    }
  }, [mode]);

  const loadDetail = useCallback(async (id: string) => {
    if (!id) {
      setSubjects([]);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const payload = await authenticatedRequest(
        `/api/production/conductors/${encodeURIComponent(id)}`,
      );
      if (
        !isRecord(payload) ||
        !isConductor(payload.conductor) ||
        !Array.isArray(payload.subjects) ||
        !payload.subjects.every(isSubject)
      ) {
        throw new Error("Le conducteur reçu est invalide.");
      }
      setSubjects(payload.subjects as Subject[]);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Impossible de charger ce conducteur.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadConductors();
    void loadJournalists();
  }, [loadConductors, loadJournalists]);

  useEffect(() => {
    void loadDetail(selectedId);
  }, [loadDetail, selectedId]);

  const createConductor = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const payload = await authenticatedRequest("/api/production/conductors", {
        method: "POST",
        body: JSON.stringify({ name: conductorName, airDate: conductorDate }),
      });
      if (!isRecord(payload) || !isConductor(payload.conductor)) {
        throw new Error("Le serveur n’a pas confirmé le conducteur.");
      }
      setConductors((current) => [payload.conductor as Conductor, ...current]);
      setSelectedId((payload.conductor as Conductor).id);
      setConductorName("");
      setNotice("Le conducteur a été créé.");
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Impossible de créer le conducteur.");
    } finally {
      setSaving(false);
    }
  };

  const saveSubject = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedId) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    const payload = {
      title: form.title,
      angle: form.angle,
      showName: form.showName,
      subjectType: form.subjectType,
      jriId: form.jriId || null,
      durationSeconds: Number(form.durationSeconds),
      guestNames: form.guestNames.split(",").map((name) => name.trim()).filter(Boolean),
      script: form.script,
      studioNotes: form.studioNotes,
    };
    try {
      const response = await authenticatedRequest(
        editingId
          ? `/api/production/subjects/${encodeURIComponent(editingId)}`
          : `/api/production/conductors/${encodeURIComponent(selectedId)}/subjects`,
        {
          method: editingId ? "PATCH" : "POST",
          body: JSON.stringify(payload),
        },
      );
      const subject = isRecord(response) ? response.subject : null;
      if (!isSubject(subject)) throw new Error("Le serveur n’a pas confirmé le sujet.");
      setSubjects((current) =>
        editingId
          ? current.map((item) => (item.id === subject.id ? subject : item))
          : [...current, subject].sort((a, b) => a.position - b.position),
      );
      setFormOpen(false);
      setEditingId(null);
      setForm(emptySubject());
      setNotice(editingId ? "Le sujet a été modifié." : "Le sujet a été ajouté au conducteur.");
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Impossible d’enregistrer le sujet.");
    } finally {
      setSaving(false);
    }
  };

  const patchSubject = async (id: string, changes: Record<string, unknown>) => {
    setError(null);
    setNotice(null);
    try {
      const payload = await authenticatedRequest(`/api/production/subjects/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: JSON.stringify(changes),
      });
      const subject = isRecord(payload) ? payload.subject : null;
      if (!isSubject(subject)) throw new Error("Le serveur n’a pas confirmé la modification.");
      setSubjects((current) =>
        current.map((item) => (item.id === subject.id ? subject : item)).sort((a, b) => a.position - b.position),
      );
      return subject;
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Impossible de modifier le sujet.");
      return null;
    }
  };

  const archiveSubject = async (subject: Subject) => {
    if (!window.confirm(`Archiver « ${subject.title} » ?`)) return;
    setSaving(true);
    try {
      await authenticatedRequest(`/api/production/subjects/${encodeURIComponent(subject.id)}`, {
        method: "DELETE",
      });
      setSubjects((current) => current.filter((item) => item.id !== subject.id));
      setNotice("Le sujet a été archivé.");
    } catch (archiveError) {
      setError(archiveError instanceof Error ? archiveError.message : "Impossible d’archiver le sujet.");
    } finally {
      setSaving(false);
    }
  };

  const moveSubject = async (subject: Subject, direction: -1 | 1) => {
    const ordered = [...subjects].sort((a, b) => a.position - b.position);
    const index = ordered.findIndex((entry) => entry.id === subject.id);
    const target = ordered[index + direction];
    if (!target) return;
    setSaving(true);
    const first = await patchSubject(subject.id, { position: target.position });
    const second = first && (await patchSubject(target.id, { position: subject.position }));
    if (first && second) setNotice("L’ordre du conducteur a été mis à jour.");
    setSaving(false);
  };

  const openNewSubject = () => {
    setEditingId(null);
    setForm(emptySubject());
    setFormOpen(true);
    setError(null);
    setNotice(null);
  };

  const openEditSubject = (subject: Subject) => {
    setEditingId(subject.id);
    setForm({
      title: subject.title,
      angle: subject.angle,
      showName: subject.show_name,
      subjectType: subject.subject_type,
      jriId: subject.jri_id ?? "",
      durationSeconds: String(subject.duration_seconds),
      guestNames: subject.guest_names.join(", "),
      script: subject.script,
      studioNotes: subject.studio_notes,
    });
    setFormOpen(true);
    setError(null);
    setNotice(null);
  };

  const totalDuration = useMemo(
    () => subjects.reduce((total, subject) => total + subject.duration_seconds, 0),
    [subjects],
  );

  const title =
    mode === "writing"
      ? "Conducteur de rédaction"
      : mode === "timeline"
        ? "Timeline Chef d’Édition"
        : "Conducteur Présentateur";

  return (
    <>
      <PageHeader
        eyebrow={mode === "presenter" ? "Espace antenne" : "Production éditoriale"}
        title={title}
        description={
          mode === "writing"
            ? "Un conducteur par émission et par date, avec suivi des sujets jusqu’à la diffusion."
            : mode === "timeline"
              ? "Ordonnez les séquences du plateau, leurs durées, invités et JRI."
              : "Scripts, timing à l’antenne et préparation des intervenants."
        }
        actions={
          mode === "writing" && canEdit && selectedId ? (
            <button
              type="button"
              onClick={openNewSubject}
              className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white hover:bg-navy-3"
            >
              + Ajouter un sujet
            </button>
          ) : null
        }
      />

      <div className="space-y-6 p-5 md:p-8">
        {(error || notice) && (
          <div
            role={error ? "alert" : "status"}
            className={`rounded-xl border px-4 py-3 text-sm ${
              error
                ? "border-red-200 bg-red-50 text-red-800"
                : "border-emerald-200 bg-emerald-50 text-emerald-800"
            }`}
          >
            {error || notice}
          </div>
        )}

        <section className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_auto]">
          <div className="flex flex-col gap-3 rounded-card border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-end">
            <label className="flex-1 space-y-1.5 text-sm font-semibold text-slate-700">
              Conducteur · Nom + date
              <select
                value={selectedId}
                onChange={(event) => setSelectedId(event.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-normal"
              >
                {conductors.length === 0 && <option value="">Aucun conducteur</option>}
                {conductors.map((conductor) => (
                  <option key={conductor.id} value={conductor.id}>
                    {conductor.name} ·{" "}
                    {new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium" }).format(
                      new Date(`${conductor.air_date}T12:00:00`),
                    )}
                  </option>
                ))}
              </select>
            </label>
            {selectedConductor && (
              <div className="text-sm text-slate-600">
                <span className="font-semibold text-navy">{subjects.length}</span> sujets ·{" "}
                <span className="font-semibold text-navy">{formatTime(totalDuration)}</span> durée cumulée
              </div>
            )}
          </div>

          {mode === "writing" && canEdit && (
            <form
              onSubmit={createConductor}
              className="grid gap-3 rounded-card border border-slate-200 bg-white p-5 shadow-sm sm:grid-cols-[1fr_auto_auto]"
            >
              <label className="space-y-1.5 text-sm font-semibold text-slate-700">
                Nom du conducteur
                <input
                  required
                  maxLength={120}
                  value={conductorName}
                  onChange={(event) => setConductorName(event.target.value)}
                  placeholder="Journal de 19 h 30"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal"
                />
              </label>
              <label className="space-y-1.5 text-sm font-semibold text-slate-700">
                Date
                <input
                  required
                  type="date"
                  value={conductorDate}
                  onChange={(event) => setConductorDate(event.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2.5 font-normal"
                />
              </label>
              <button
                type="submit"
                disabled={saving}
                className="self-end rounded-lg border border-navy px-4 py-2.5 text-sm font-semibold text-navy hover:bg-slate-50 disabled:opacity-50"
              >
                {saving ? "Création…" : "Créer"}
              </button>
            </form>
          )}
        </section>

        {formOpen && (mode === "writing" || mode === "timeline") && canEdit && (
          <section className="rounded-card border border-blue-100 bg-white p-5 shadow-sm md:p-6">
            <div className="mb-5 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-navy">
                  {editingId ? "Modifier le sujet" : "Ajouter un sujet au conducteur"}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Le statut « Livré » enregistre automatiquement la date de livraison.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100"
              >
                Fermer
              </button>
            </div>
            <form onSubmit={saveSubject} className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              <label className="space-y-1.5 text-sm font-medium text-slate-700">
                Sujet
                <input
                  required
                  maxLength={180}
                  value={form.title}
                  onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal"
                  placeholder="Résumé du sujet"
                />
              </label>
              <label className="space-y-1.5 text-sm font-medium text-slate-700">
                Angle
                <input
                  maxLength={1000}
                  value={form.angle}
                  onChange={(event) => setForm((current) => ({ ...current, angle: event.target.value }))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal"
                  placeholder="Angle éditorial"
                />
              </label>
              <label className="space-y-1.5 text-sm font-medium text-slate-700">
                Émission
                <input
                  maxLength={120}
                  value={form.showName}
                  onChange={(event) => setForm((current) => ({ ...current, showName: event.target.value }))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal"
                  placeholder="Journal de 19 h 30"
                />
              </label>
              <label className="space-y-1.5 text-sm font-medium text-slate-700">
                Type de sujet
                <select
                  value={form.subjectType}
                  onChange={(event) => {
                    if (isSubjectType(event.target.value)) {
                      const subjectType = event.target.value;
                      setForm((current) => ({ ...current, subjectType }));
                    }
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-normal"
                >
                  {SUBJECT_TYPES.map((type) => (
                    <option key={type.value} value={type.value}>{type.label}</option>
                  ))}
                </select>
              </label>
              <label className="space-y-1.5 text-sm font-medium text-slate-700">
                JRI responsable
                <select
                  value={form.jriId}
                  onChange={(event) => setForm((current) => ({ ...current, jriId: event.target.value }))}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-normal"
                >
                  <option value="">À affecter</option>
                  {journalists.map((journalist) => (
                    <option key={journalist.id} value={journalist.id}>{journalist.nom}</option>
                  ))}
                </select>
              </label>
              <label className="space-y-1.5 text-sm font-medium text-slate-700">
                Durée (secondes)
                <input
                  type="number"
                  min={0}
                  max={86400}
                  value={form.durationSeconds}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, durationSeconds: event.target.value }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal"
                />
              </label>
              <label className="space-y-1.5 text-sm font-medium text-slate-700 md:col-span-2 xl:col-span-3">
                Invités / intervenants de la séquence
                <input
                  value={form.guestNames}
                  onChange={(event) => setForm((current) => ({ ...current, guestNames: event.target.value }))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal"
                  placeholder="Séparez les noms par une virgule"
                />
              </label>
              <label className="space-y-1.5 text-sm font-medium text-slate-700 md:col-span-2 xl:col-span-3">
                Script présentateur
                <textarea
                  rows={3}
                  maxLength={12000}
                  value={form.script}
                  onChange={(event) => setForm((current) => ({ ...current, script: event.target.value }))}
                  className="w-full resize-y rounded-lg border border-slate-300 px-3 py-2.5 font-normal"
                  placeholder="Texte à lire à l’antenne"
                />
              </label>
              <label className="space-y-1.5 text-sm font-medium text-slate-700 md:col-span-2 xl:col-span-3">
                Notes plateau
                <textarea
                  rows={2}
                  maxLength={4000}
                  value={form.studioNotes}
                  onChange={(event) => setForm((current) => ({ ...current, studioNotes: event.target.value }))}
                  className="w-full resize-y rounded-lg border border-slate-300 px-3 py-2.5 font-normal"
                  placeholder="Consignes de réalisation, relances et points de vigilance"
                />
              </label>
              <div className="flex justify-end gap-3 md:col-span-2 xl:col-span-3">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-accent px-5 py-2 text-sm font-semibold text-white disabled:opacity-50"
                >
                  {saving ? "Enregistrement…" : editingId ? "Enregistrer" : "Ajouter au conducteur"}
                </button>
              </div>
            </form>
          </section>
        )}

        {mode === "writing" && (
          <WritingTable
            subjects={subjects}
            loading={loading}
            canEdit={canEdit}
            saving={saving}
            onWorkflow={(subject, workflowState) =>
              void patchSubject(subject.id, { workflowState })
            }
            onBroadcast={(subject, value) =>
              void patchSubject(subject.id, {
                broadcastAt: value ? new Date(value).toISOString() : null,
              })
            }
            onEdit={openEditSubject}
            onArchive={archiveSubject}
          />
        )}
        {mode === "timeline" && (
          <TimelineBoard
            subjects={subjects}
            loading={loading}
            canEdit={canEdit}
            isJournalist={isJournalist}
            saving={saving}
            onMove={moveSubject}
            onEdit={openEditSubject}
            onPatch={patchSubject}
          />
        )}
        {mode === "presenter" && (
          <PresenterBoard
            subjects={subjects}
            loading={loading}
            saving={saving}
            onPatch={patchSubject}
          />
        )}
      </div>
    </>
  );
}

function WritingTable({
  subjects,
  loading,
  canEdit,
  saving,
  onWorkflow,
  onBroadcast,
  onEdit,
  onArchive,
}: {
  subjects: Subject[];
  loading: boolean;
  canEdit: boolean;
  saving: boolean;
  onWorkflow: (subject: Subject, state: SubjectWorkflow) => void;
  onBroadcast: (subject: Subject, value: string) => void;
  onEdit: (subject: Subject) => void;
  onArchive: (subject: Subject) => void;
}) {
  return (
    <section className="overflow-hidden rounded-card border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
        <div>
          <h2 className="font-bold text-navy">Conducteur · sujets</h2>
          <p className="mt-1 text-xs text-slate-500">
            {subjects.length} séquence{subjects.length === 1 ? "" : "s"} · tableau de suivi en 13 colonnes
          </p>
        </div>
        <span className="rounded-lg bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-800">
          6 types · 5 étapes de workflow
        </span>
      </div>
      {loading ? (
        <p className="p-8 text-center text-sm text-slate-500">Chargement du conducteur…</p>
      ) : subjects.length === 0 ? (
        <p className="p-8 text-center text-sm text-slate-500">Ajoutez un sujet pour construire le conducteur.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1640px] text-left text-xs">
            <thead className="bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500">
              <tr>
                <th className="w-44 px-3 py-3">Sujet</th>
                <th className="w-48 px-3 py-3">Angle</th>
                <th className="w-36 px-3 py-3">Émission</th>
                <th className="w-32 px-3 py-3">Type (6)</th>
                <th className="w-32 px-3 py-3">JRI</th>
                {SUBJECT_WORKFLOW.map((step) => (
                  <th key={step.value} className="w-24 px-2 py-3 text-center">{step.label}</th>
                ))}
                <th className="w-32 px-3 py-3">Livré le</th>
                <th className="w-44 px-3 py-3">Diffusion</th>
                <th className="w-28 px-3 py-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {subjects.map((subject) => (
                <tr key={subject.id} className="align-top hover:bg-slate-50/70">
                  <td className="px-3 py-3 font-semibold text-navy">{subject.title}</td>
                  <td className="px-3 py-3 text-slate-600">{subject.angle || "—"}</td>
                  <td className="px-3 py-3 text-slate-600">{subject.show_name || "—"}</td>
                  <td className="px-3 py-3 text-slate-600">
                    {SUBJECT_TYPES.find((type) => type.value === subject.subject_type)?.label}
                  </td>
                  <td className="px-3 py-3 text-slate-600">{subject.jri_name || "Non affecté"}</td>
                  {SUBJECT_WORKFLOW.map((step) => (
                    <td key={step.value} className="px-1.5 py-3 text-center">
                      <button
                        type="button"
                        disabled={!canEdit || saving || subject.workflow_state === step.value}
                        aria-label={`${subject.title} : ${step.label}`}
                        aria-pressed={subject.workflow_state === step.value}
                        onClick={() => onWorkflow(subject, step.value)}
                        className={workflowButtonStyle(subject.workflow_state === step.value)}
                      >
                        {subject.workflow_state === step.value ? "✓ " : ""}
                        {step.label}
                      </button>
                    </td>
                  ))}
                  <td className="whitespace-nowrap px-3 py-3 text-slate-600">
                    {formatDateTime(subject.delivered_at)}
                  </td>
                  <td className="px-3 py-3">
                    <input
                      type="datetime-local"
                      aria-label={`Heure de diffusion de ${subject.title}`}
                      disabled={!canEdit || saving}
                      value={toLocalDateTime(subject.broadcast_at)}
                      onBlur={(event) => {
                        const nextValue = event.currentTarget.value;
                        if (nextValue !== toLocalDateTime(subject.broadcast_at)) {
                          onBroadcast(subject, nextValue);
                        }
                      }}
                      className="w-40 rounded-md border border-slate-200 px-2 py-1.5 text-[11px] disabled:bg-slate-100"
                    />
                  </td>
                  <td className="whitespace-nowrap px-3 py-3">
                    {canEdit && (
                      <>
                        <button
                          type="button"
                          onClick={() => onEdit(subject)}
                          className="rounded-md px-2 py-1.5 font-semibold text-blue-700 hover:bg-blue-50"
                        >
                          Modifier
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => onArchive(subject)}
                          className="rounded-md px-2 py-1.5 font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                        >
                          Archiver
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function TimelineBoard({
  subjects,
  loading,
  canEdit,
  isJournalist,
  saving,
  onMove,
  onEdit,
  onPatch,
}: {
  subjects: Subject[];
  loading: boolean;
  canEdit: boolean;
  isJournalist: boolean;
  saving: boolean;
  onMove: (subject: Subject, direction: -1 | 1) => void;
  onEdit: (subject: Subject) => void;
  onPatch: (id: string, changes: Record<string, unknown>) => Promise<Subject | null>;
}) {
  const orderedSubjects = [...subjects].sort((a, b) => a.position - b.position);
  let elapsed = 0;
  return (
    <section className="rounded-card border border-slate-200 bg-white p-5 shadow-sm md:p-7">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-navy">Chronologie plateau</h2>
          <p className="mt-1 text-sm text-slate-500">
            Durée cumulée, invités par séquence, JRI et ordre du conducteur
          </p>
        </div>
        <div className="rounded-xl bg-slate-50 px-4 py-2 text-sm font-semibold text-navy">
          Durée totale · {formatTime(orderedSubjects.reduce((sum, item) => sum + item.duration_seconds, 0))}
        </div>
      </div>
      {loading ? (
        <p className="py-10 text-center text-sm text-slate-500">Chargement de la timeline…</p>
      ) : orderedSubjects.length === 0 ? (
        <p className="py-10 text-center text-sm text-slate-500">Aucune séquence dans ce conducteur.</p>
      ) : (
        <ol className="space-y-3">
          {orderedSubjects.map((subject, index) => {
            const startSeconds = elapsed;
            elapsed += subject.duration_seconds;
            return (
              <li key={subject.id} className="relative grid gap-4 rounded-2xl border border-slate-200 p-4 md:grid-cols-[120px_minmax(0,1fr)_auto] md:items-center">
                <div className="flex items-center gap-3 md:block">
                  <span className="text-lg font-black text-navy">{formatTime(startSeconds)}</span>
                  <span className="text-xs text-slate-500">+{formatTime(subject.duration_seconds)}</span>
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-bold text-navy">{subject.title}</h3>
                    <span className="rounded-full bg-blue-50 px-2 py-1 text-[10px] font-semibold text-blue-700">
                      {SUBJECT_TYPES.find((type) => type.value === subject.subject_type)?.label}
                    </span>
                  </div>
                  {subject.angle && <p className="mt-1 text-sm text-slate-600">{subject.angle}</p>}
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                    <span>JRI · {subject.jri_name || "À affecter"}</span>
                    <span>Émission · {subject.show_name || "À préciser"}</span>
                    <span>
                      Invités · {subject.guest_names.length ? subject.guest_names.join(", ") : "Aucun renseigné"}
                    </span>
                  </div>
                  {isJournalist && subject.jri_id && (
                    <label className="mt-3 block max-w-lg text-xs font-semibold text-slate-600">
                      Angle / retour JRI
                      <input
                        defaultValue={subject.angle}
                        onBlur={(event) => {
                          if (event.currentTarget.value !== subject.angle) {
                            void onPatch(subject.id, { angle: event.currentTarget.value });
                          }
                        }}
                        className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-normal"
                      />
                    </label>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2 md:justify-end">
                  {canEdit && (
                    <>
                      <button
                        type="button"
                        disabled={saving || index === 0}
                        onClick={() => onMove(subject, -1)}
                        aria-label={`Monter ${subject.title}`}
                        className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-bold text-navy disabled:opacity-40"
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        disabled={saving || index === orderedSubjects.length - 1}
                        onClick={() => onMove(subject, 1)}
                        aria-label={`Descendre ${subject.title}`}
                        className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-bold text-navy disabled:opacity-40"
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        onClick={() => onEdit(subject)}
                        className="rounded-lg bg-slate-100 px-3 py-2 text-xs font-semibold text-navy hover:bg-slate-200"
                      >
                        Invités / JRI / durée
                      </button>
                    </>
                  )}
                  <span className="rounded-lg bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-600">
                    {subject.workflow_state === "diffuse" ? "Diffusé" : "En préparation"}
                  </span>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

function PresenterBoard({
  subjects,
  loading,
  saving,
  onPatch,
}: {
  subjects: Subject[];
  loading: boolean;
  saving: boolean;
  onPatch: (id: string, changes: Record<string, unknown>) => Promise<Subject | null>;
}) {
  const [drafts, setDrafts] = useState<Record<string, { script: string; studioNotes: string }>>({});

  useEffect(() => {
    setDrafts(
      Object.fromEntries(
        subjects.map((subject) => [
          subject.id,
          { script: subject.script, studioNotes: subject.studio_notes },
        ]),
      ),
    );
  }, [subjects]);

  return (
    <div className="space-y-5">
      <section className="grid gap-4 sm:grid-cols-3">
        <KpiCard label="Séquences antenne" value={subjects.length} hint="Dans ce conducteur" />
        <KpiCard
          label="Durée totale"
          value={formatTime(subjects.reduce((sum, subject) => sum + subject.duration_seconds, 0))}
          hint="Timing cumulé"
        />
        <KpiCard
          label="Intervenants prêts"
          value={`${subjects.filter((subject) => subject.presenter_ready).length}/${subjects.length}`}
          hint="Préparation plateau"
          tone="live"
        />
      </section>
      <section className="rounded-card border border-slate-200 bg-white p-5 shadow-sm md:p-7">
        <div className="mb-5">
          <h2 className="text-lg font-bold text-navy">Conducteur micro · scripts et notes plateau</h2>
          <p className="mt-1 text-sm text-slate-500">
            Chaque séquence regroupe le timing, le texte antenne et les invités préparés.
          </p>
        </div>
        {loading ? (
          <p className="py-10 text-center text-sm text-slate-500">Chargement des séquences…</p>
        ) : subjects.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-500">Aucun sujet n’est encore affecté à ce conducteur.</p>
        ) : (
          <div className="space-y-4">
            {[...subjects]
              .sort((a, b) => a.position - b.position)
              .map((subject, index) => {
                const draft = drafts[subject.id] ?? {
                  script: subject.script,
                  studioNotes: subject.studio_notes,
                };
                return (
                  <article key={subject.id} className="rounded-2xl border border-slate-200 p-4 md:p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="text-xs font-semibold uppercase tracking-wide text-blue-700">
                          Séquence {index + 1} · {formatTime(subject.duration_seconds)}
                        </div>
                        <h3 className="mt-1 text-lg font-bold text-navy">{subject.title}</h3>
                        <p className="mt-1 text-sm text-slate-600">{subject.angle || "Angle à préciser"}</p>
                      </div>
                      <span className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                        subject.presenter_ready
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-amber-50 text-amber-800"
                      }`}>
                        {subject.presenter_ready ? "Prêt antenne" : "Préparation à finaliser"}
                      </span>
                    </div>
                    <div className="mt-4 grid gap-4 lg:grid-cols-2">
                      <label className="text-sm font-semibold text-slate-700">
                        Script à l’antenne
                        <textarea
                          rows={5}
                          maxLength={12000}
                          value={draft.script}
                          onChange={(event) =>
                            setDrafts((current) => ({
                              ...current,
                              [subject.id]: { ...draft, script: event.target.value },
                            }))
                          }
                          className="mt-1.5 w-full resize-y rounded-lg border border-slate-300 px-3 py-2.5 font-normal"
                          placeholder="Texte, lancement, relances et transitions"
                        />
                      </label>
                      <label className="text-sm font-semibold text-slate-700">
                        Notes plateau
                        <textarea
                          rows={5}
                          maxLength={4000}
                          value={draft.studioNotes}
                          onChange={(event) =>
                            setDrafts((current) => ({
                              ...current,
                              [subject.id]: { ...draft, studioNotes: event.target.value },
                            }))
                          }
                          className="mt-1.5 w-full resize-y rounded-lg border border-slate-300 px-3 py-2.5 font-normal"
                          placeholder="Oreillette, placement, transitions et points de vigilance"
                        />
                      </label>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                      <div className="text-xs text-slate-500">
                        Intervenants · {subject.guest_names.length ? subject.guest_names.join(", ") : "aucun renseigné"}
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() =>
                            void onPatch(subject.id, {
                              presenterReady: !subject.presenter_ready,
                            })
                          }
                          className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-navy disabled:opacity-50"
                        >
                          {subject.presenter_ready ? "Repasser en préparation" : "Marquer prêt"}
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() =>
                            void onPatch(subject.id, {
                              script: draft.script,
                              studioNotes: draft.studioNotes,
                            })
                          }
                          className="rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
                        >
                          {saving ? "Enregistrement…" : "Enregistrer"}
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
          </div>
        )}
      </section>
    </div>
  );
}
