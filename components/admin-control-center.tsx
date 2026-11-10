"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { ActivityChart } from "@/components/activity-chart";
import { authenticatedRequest } from "@/lib/api-client";
import { groupTotal, type ControlGroup, type ControlSnapshot, type ServiceCheck } from "@/lib/admin-control";
import { CONTENT_KINDS, NEWSROOM_STAGES, workDay } from "@/lib/newsroom";
import { useNewsroomRealtime } from "@/lib/use-newsroom-realtime";

const field = "w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100";
const button = "inline-flex min-h-10 items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-navy hover:bg-slate-50 disabled:opacity-50";
export const controlDate = (value: string | null) => value ? new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeZone: "Africa/Lagos" }).format(new Date(value.length === 10 ? `${value}T12:00:00+01:00` : value)) : "Date non renseignée";

export function AdminControlCenter() {
  const router = useRouter();
  const [date, setDate] = useState(workDay);
  const [data, setData] = useState<ControlSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const payload = await authenticatedRequest(`/api/admin/control?date=${date}`) as ControlSnapshot;
      if (!Array.isArray(payload.groups) || !Array.isArray(payload.pipeline)) throw new Error("La vue générale reçue est invalide.");
      setData(payload);
    } catch (cause) { setData(null); setError(cause instanceof Error ? cause.message : "Chargement impossible."); }
    finally { setLoading(false); }
  }, [date]);
  useEffect(() => { void load(); }, [load]);
  useNewsroomRealtime(load);
  const groups = data?.groups ?? [];
  const metrics = [
    { filter: "sujets" as const, label: "Sujets actifs", hint: "Conducteurs et suivi rédactionnel", href: "/administration/dossiers?filter=sujets", value: groupTotal(groups, "sujets") },
    { filter: "emissions" as const, label: "Émissions", hint: "Conducteurs de la journée", href: `/administration/dossiers?group=emissions&date=${date}`, value: groupTotal(groups, "emissions") },
    { filter: "validations" as const, label: "Validations", hint: "Production, articles et digital", href: "/administration/actions?filter=validations", value: groupTotal(groups, "validations") },
    { filter: "collaborateurs" as const, label: "Collaborateurs", hint: `${groupTotal(groups, "collaborateurs") ?? "—"} compte(s) en attente`, href: "/admin", value: data?.collaborators ?? null },
    { filter: "retards" as const, label: "Retards", hint: "Missions et tâches hors délai", href: "/administration/actions?filter=retards", value: groupTotal(groups, "retards") },
    { filter: "incidents" as const, label: "Incidents", hint: "Alertes opérationnelles actives", href: "/administration/actions?filter=incidents", value: groupTotal(groups, "incidents") },
  ];
  const warnings = groups.filter((group) => group.error);
  const priorities = groups.filter((group) => ["validations", "collaborateurs", "retards", "incidents"].includes(group.filter) && (group.total ?? 0) > 0);
  return <>
    <PageHeader mobileHidden eyebrow="TV+A OS / Administration générale" title="Vue générale" description="Le centre de contrôle opérationnel de TV+ Afrique."
      actions={<><label className="sr-only" htmlFor="control-date">Journée de supervision</label><input id="control-date" type="date" value={date} onChange={(event) => { if (event.target.value) setDate(event.target.value); }} className={`${field} max-w-44`} /><button className={button} disabled={loading} onClick={() => void load()}>{loading ? "Actualisation…" : "Actualiser"}</button></>} />
    <div className="space-y-6 p-5 lg:p-8">
      <h1 className="sr-only md:hidden">Vue générale</h1>
      <div className="flex items-center justify-between gap-2 md:hidden" role="group" aria-label="Supervision du jour">
        <label htmlFor="control-date-mobile" className="min-w-0 text-xs font-medium text-slate-600">
          <span className="sr-only">Journée de supervision</span>
          <input id="control-date-mobile" type="date" value={date} onChange={(event) => { if (event.target.value) setDate(event.target.value); }} className="min-h-11 max-w-[180px] rounded-xl border border-slate-200 bg-white px-3 text-sm text-navy" />
        </label>
        <button type="button" onClick={() => void load()} disabled={loading} aria-label={loading ? "Actualisation en cours" : "Actualiser le tableau de bord"} title="Actualiser" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-xl text-navy disabled:opacity-50">
          <span aria-hidden="true">↻</span>
        </button>
      </div>
      <div className="flex flex-col justify-between gap-4 rounded-2xl bg-navy p-6 text-white lg:flex-row lg:items-center">
        <div><p className="text-xs font-semibold uppercase tracking-[0.18em] text-blue-200">Votre média, en un regard</p><h2 className="mt-2 text-xl font-bold">Que faut-il traiter aujourd’hui ?</h2><p className="mt-2 text-sm text-slate-300">Suivez la production et les demandes qui nécessitent une intervention.</p></div>
        <form className="flex w-full gap-2 lg:max-w-md" onSubmit={(event: FormEvent) => { event.preventDefault(); if (search.trim()) router.push(`/administration/recherche?q=${encodeURIComponent(search.trim())}`); }}><label className="sr-only" htmlFor="control-search">Recherche globale</label><input id="control-search" value={search} onChange={(event) => setSearch(event.target.value)} className={field} placeholder="Collaborateur, sujet, émission, article…" maxLength={100} /><button className="rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white hover:bg-blue-500">Chercher</button></form>
      </div>
      {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error} <button onClick={() => void load()} className="ml-2 font-bold underline">Réessayer</button></div>}
      {!!warnings.length && <p role="status" className="rounded-xl bg-amber-50 p-4 text-sm text-amber-800">Sources indisponibles : {warnings.map((group) => group.label).join(", ")}. Les autres informations restent consultables.</p>}
      <section aria-label="Indicateurs opérationnels" className="grid grid-cols-2 gap-3 xl:grid-cols-6">{metrics.map((metric) => <Link key={metric.filter} href={metric.href} className="group min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md"><div className="flex justify-between gap-2"><h2 className="text-xs font-bold uppercase tracking-wide text-slate-500">{metric.label}</h2><span aria-hidden="true" className="text-slate-400 group-hover:text-blue-600">↗</span></div><p className="mt-3 text-3xl font-black tabular-nums text-navy">{loading ? "…" : metric.value === null ? "—" : metric.value.toLocaleString("fr-FR")}</p><p className="mt-2 text-xs leading-5 text-slate-500">{metric.hint}</p></Link>)}</section>
      <div className="grid gap-6 xl:grid-cols-[1.3fr_1fr]">
        {!data || data.pipeline.every((entry) => entry.value === null) ? <section className="rounded-xl border border-slate-200 bg-white p-5"><h2 className="font-bold text-navy">Pipeline des sujets</h2><p className="mt-4 text-sm text-slate-500">{loading ? "Chargement du pipeline…" : "Le pipeline est temporairement indisponible."}</p></section> : <ActivityChart title="Pipeline des sujets" description="Répartition réelle des sujets non archivés dans les conducteurs. Le suivi rédactionnel conserve son propre registre." values={(data?.pipeline ?? []).filter((stage): stage is { label: string; value: number } => stage.value !== null)} />}
        <section className="rounded-xl border border-slate-200 bg-white p-5"><div className="flex items-center justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-widest text-blue-600">À traiter</p><h2 className="mt-1 text-lg font-bold text-navy">Centre d’actions</h2></div><Link href="/administration/actions" className="text-sm font-semibold text-blue-700">Tout voir →</Link></div>
          {loading ? <p className="mt-5 text-sm text-slate-500">Chargement des priorités…</p> : !data ? <p className="mt-5 text-sm text-slate-500">Les priorités sont indisponibles.</p> : !priorities.length ? <p className="mt-5 rounded-lg bg-emerald-50 p-4 text-sm text-emerald-800">Aucune demande en attente dans les sources disponibles.</p> : <ul className="mt-4 divide-y divide-slate-100">{priorities.map((group) => <li key={group.key}><Link href={`/administration/dossiers?group=${group.key}`} className="flex items-center justify-between gap-3 py-3"><span className="text-sm font-semibold text-slate-700">{group.label}</span><span className="rounded-full bg-amber-50 px-3 py-1 text-sm font-bold text-amber-800">{group.total}</span></Link></li>)}</ul>}
        </section>
      </div>
      <ControlRecordGroup group={groups.find((group) => group.key === "emissions")} title={`Programmation du ${controlDate(date)}`} loading={loading} />
      <div className="grid gap-6 xl:grid-cols-2"><AdminServices compact /><RecentActivity compact /></div>
      <p className="text-xs text-slate-500">Journée et dates en UTC+1. Les compteurs de sujets et demandes couvrent les dossiers actifs ; les émissions sont filtrées sur la journée sélectionnée. {data && `Actualisé à ${new Date(data.generatedAt).toLocaleTimeString("fr-FR")}.`}</p>
    </div>
  </>;
}

export function ControlRecordGroup({ group, title, loading = false }: { group?: ControlGroup; title?: string; loading?: boolean }) {
  return <section className="overflow-hidden rounded-xl border border-slate-200 bg-white"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4"><div><h2 className="font-bold text-navy">{title ?? group?.label ?? "Dossiers"}</h2>{group && <p className="mt-1 text-xs text-slate-500">{group.total === null ? "Source indisponible" : `${group.total} dossier(s)`}</p>}</div>{group && <Link href={`/administration/dossiers?group=${group.key}`} className="text-sm font-semibold text-blue-700">Voir la liste →</Link>}</div>
    {loading ? <p role="status" className="p-5 text-sm text-slate-500">Chargement…</p> : group?.error ? <p role="alert" className="p-5 text-sm text-red-700">{group.error}</p> : !group ? <p className="p-5 text-sm text-slate-500">Données indisponibles.</p> : !group.items.length ? <p className="p-5 text-sm text-slate-500">Aucun dossier dans ce périmètre.</p> : <ul className="divide-y divide-slate-100">{group.items.map((item) => <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 p-5"><div className="min-w-0"><h3 className="break-words text-sm font-semibold text-navy">{item.title}</h3><p className="mt-1 text-xs text-slate-500">{item.status.replace(/_/g, " ")} · {controlDate(item.date)}</p></div><Link href={item.href} className={button}>Ouvrir le module →</Link></li>)}</ul>}
  </section>;
}

export function AdminServices({ compact = false }: { compact?: boolean }) {
  const [tab, setTab] = useState<"metier" | "integrations" | "securite" | "maintenance">("maintenance");
  const [services, setServices] = useState<ServiceCheck[]>([]);
  const [configuration, setConfiguration] = useState<Record<string, unknown> | null>(null);
  const [error, setError] = useState(""); const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    setLoading(true); setError("");
    try { const payload = await authenticatedRequest("/api/admin/control?view=system") as { services: ServiceCheck[]; configuration: Record<string, unknown> }; if (!Array.isArray(payload.services)) throw new Error("État des services invalide."); setServices(payload.services); setConfiguration(payload.configuration); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Supervision indisponible."); } finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  return <section className="rounded-xl border border-slate-200 bg-white p-5"><div className="flex items-center justify-between gap-3"><h2 className="text-lg font-bold text-navy">État des services</h2>{compact ? <Link href="/administration/systeme" className="text-sm font-semibold text-blue-700">Détails →</Link> : <button className={button} disabled={loading} onClick={() => void load()}>Contrôler à nouveau</button>}</div><p className="mt-1 text-xs text-slate-500">Contrôles observés à la demande ; disponibilité non garantie entre deux lectures.</p>
    {!compact && <div className="mt-5 flex flex-wrap gap-2" role="group" aria-label="Espaces de configuration">{([{ key: "metier", label: "Configuration métier" }, { key: "integrations", label: "Intégrations et automatisations" }, { key: "securite", label: "Sécurité et accès" }, { key: "maintenance", label: "Maintenance et supervision" }] as const).map((item) => <button key={item.key} type="button" aria-pressed={tab === item.key} onClick={() => setTab(item.key)} className={`${button} ${tab === item.key ? "!border-blue-300 !bg-blue-50 !text-blue-800" : ""}`}>{item.label}</button>)}</div>}
    {!compact && tab === "metier" && <div className="mt-5 space-y-4 rounded-xl bg-slate-50 p-5"><h3 className="font-bold text-navy">Référentiel métier actuel</h3><p className="text-sm text-slate-600">Les formats et étapes ci-dessous sont ceux utilisés dans le suivi rédactionnel. Leur personnalisation avancée nécessite une évolution des règles de validation.</p><div><h4 className="text-sm font-semibold text-slate-700">Formats de contenus</h4><p className="mt-1 text-sm text-slate-600">{CONTENT_KINDS.map((item) => item.label).join(" · ")}</p></div><div><h4 className="text-sm font-semibold text-slate-700">Étapes du suivi</h4><p className="mt-1 text-sm text-slate-600">{NEWSROOM_STAGES.map((item) => item.label).join(" → ")}</p></div><Link href="/redaction/repertoire" className="inline-block text-sm font-semibold text-blue-700">Consulter les rubriques et les émissions →</Link></div>}
    {!compact && tab === "securite" && <div className="mt-5 space-y-3 rounded-xl bg-slate-50 p-5"><h3 className="font-bold text-navy">Gestion des accès</h3><p className="text-sm leading-6 text-slate-600">Les données du centre de contrôle sont réservées aux administrateurs. Les opérations métier vérifient les droits dans les API. Les fonctions de direction ne confèrent pas automatiquement le niveau administrateur.</p><div className="flex flex-wrap gap-3"><Link href="/admin" className={button}>Comptes et fonctions</Link><Link href="/administration/permissions" className={button}>Matrice des accès</Link></div><p className="text-xs text-slate-500">L’authentification renforcée et les sessions doivent être administrées depuis Supabase Auth. La séparation superadministrateur / administrateur reste une évolution dédiée.</p></div>}
    {error && <p role="alert" className="mt-4 text-sm text-red-700">{error}</p>}{loading && <p role="status" className="mt-4 text-sm text-slate-500">Contrôle des services…</p>}
    <ul className="mt-4 divide-y divide-slate-100">{(compact ? services.slice(0, 3) : services.filter((service) => tab === "maintenance" ? ["database", "storage", "backups"].includes(service.key) : tab === "integrations" ? ["watch", "ai", "external", "storage"].includes(service.key) : false)).map((service) => <li key={service.key} className="py-3"><div className="flex items-center justify-between gap-3"><h3 className="text-sm font-semibold text-navy">{service.name}</h3><span className={`rounded-full px-2 py-1 text-xs font-semibold ${service.status === "ok" ? "bg-emerald-50 text-emerald-800" : service.status === "attention" ? "bg-red-50 text-red-800" : "bg-slate-100 text-slate-600"}`}>{service.status === "ok" ? "Contrôle réussi" : service.status === "attention" ? "À vérifier" : "Non vérifié"}</span></div>{!compact && <p className="mt-1 text-xs leading-5 text-slate-500">{service.detail}</p>}</li>)}</ul>
    {!compact && configuration && <div className="mt-5 rounded-xl bg-slate-50 p-4 text-sm text-slate-600"><h3 className="font-bold text-navy">Configuration en place</h3><p className="mt-2">Fuseau : {String(configuration.timeZone)}</p><p>URL publique : {typeof configuration.siteUrl === "string" ? configuration.siteUrl : "Non renseignée"}</p><p>Signature QR invités : {configuration.guestQrConfigured ? "Configurée" : "À configurer"}</p><p className="mt-2">{String(configuration.permissions)}</p><p className="mt-2 text-xs">Les secrets restent côté serveur. La configuration avancée, les sauvegardes et les intégrations sont gérées dans les consoles des services concernés.</p></div>}
  </section>;
}

export function RecentActivity({ compact = false }: { compact?: boolean }) {
  const [rows, setRows] = useState<{ id: string; summary: string; actor_name: string; created_at: string; action: string }[]>([]);
  const [error, setError] = useState(""); const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1); const [hasMore, setHasMore] = useState(false);
  const load = useCallback(async () => { setLoading(true); setError(""); try { const payload = await authenticatedRequest(`/api/admin/activity?page=${page}&pageSize=${compact ? 5 : 20}`) as { activity: typeof rows; hasMore: boolean }; if (!Array.isArray(payload.activity)) throw new Error("Journal invalide."); setRows(payload.activity); setHasMore(payload.hasMore); } catch (cause) { setError(cause instanceof Error ? cause.message : "Journal indisponible."); } finally { setLoading(false); } }, [page, compact]);
  useEffect(() => { void load(); }, [load]);
  return <section className="rounded-xl border border-slate-200 bg-white p-5"><div className="flex items-center justify-between gap-3"><h2 className="text-lg font-bold text-navy">Activités récentes</h2>{compact ? <Link href="/administration/activite" className="text-sm font-semibold text-blue-700">Tout voir →</Link> : <button className={button} onClick={() => void load()} disabled={loading}>Actualiser</button>}</div><p className="mt-1 text-xs text-slate-500">Comptes, tâches métier, équipes et pointages enregistrés dans le journal administratif.</p>
    {error && <p role="alert" className="mt-4 text-sm text-red-700">{error}</p>}{loading && <p className="mt-4 text-sm text-slate-500">Chargement du journal…</p>}
    {!loading && !error && !rows.length && <p className="mt-4 text-sm text-slate-500">Aucune activité enregistrée.</p>}
    <ul className="mt-4 divide-y divide-slate-100">{(compact ? rows.slice(0, 5) : rows).map((row) => <li key={row.id} className="py-3"><p className="text-sm font-medium text-navy">{row.summary}</p><p className="mt-1 text-xs text-slate-500">{row.actor_name} · {controlDate(row.created_at)} · {row.action}</p></li>)}</ul>
    {!compact && <div className="mt-5 flex items-center justify-end gap-3"><button className={button} disabled={page === 1 || loading} onClick={() => setPage((current) => current - 1)}>Précédent</button><span className="text-sm text-slate-500">Page {page}</span><button className={button} disabled={!hasMore || loading} onClick={() => setPage((current) => current + 1)}>Suivant</button></div>}
  </section>;
}
