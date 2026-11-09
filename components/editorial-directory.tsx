"use client";

import Link from "next/link";
import { useState } from "react";
import { PageHeader } from "@/components/page-header";
import { EDITORIAL_CATEGORIES, EDITORIAL_SHOWS, EDITORIAL_FORMATS, EDITORIAL_PEOPLE, EDITORIAL_OTHER_PROGRAMS } from "@/lib/editorial-directory";

type Entry = { name: string; description: string; period?: string; origin?: string };

export function EditorialDirectory() {
  const [search, setSearch] = useState("");
  const [section, setSection] = useState("all");
  const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("fr");
  const query = normalize(search.trim());
  const groups: { key: string; title: string; description: string; entries: readonly Entry[] }[] = [
    { key: "categories", title: "Catégories d’actualité", description: "Les 11 rubriques du recensement fourni. Le site comporte aussi des espaces vidéos, podcasts, articles populaires et Ligne rouge.", entries: EDITORIAL_CATEGORIES },
    { key: "shows", title: "Émissions du catalogue", description: "Les huit programmes de la liste fournie. Les genres ci-dessous sont indicatifs. Les éditions datées sont organisées dans les conducteurs.", entries: EDITORIAL_SHOWS },
    { key: "formats", title: "Formats éditoriaux et audiovisuels", description: "Formats de production et de travail éditorial. Ils ne correspondent pas tous à des émissions autonomes.", entries: EDITORIAL_FORMATS },
    { key: "people", title: "Journalistes, présentateurs et signatures", description: "Recensement public partiel, à valider en interne. Les périodes indiquent les mentions du document fourni et ne garantissent pas l’appartenance à l’effectif actuel. Les postes de direction, journalistes sportifs, correspondants provinciaux et autres chroniqueurs restent à documenter.", entries: EDITORIAL_PEOPLE },
    { key: "other", title: "Autres programmes repérés", description: "Intitulés conservés séparément du catalogue principal, avec leur statut à confirmer.", entries: EDITORIAL_OTHER_PROGRAMS },
  ];
  const visible = groups.filter((group) => section === "all" || section === group.key).map((group) => ({ ...group,
    entries: group.entries.filter((entry) => normalize(`${entry.name} ${entry.description} ${entry.period ?? ""} ${entry.origin ?? ""}`).includes(query)),
  }));
  const total = visible.reduce((count, group) => count + group.entries.length, 0);
  return <>
    <PageHeader eyebrow="TV+ Afrique · Références de la rédaction" title="Répertoire éditorial"
      description="Catégories, émissions, formats et professionnels recensés au 9 novembre 2026."
      actions={<Link href="/redaction/suivi" className="rounded-lg bg-navy px-4 py-2 text-sm font-semibold text-white">Suivi des sujets</Link>} />
    <div className="space-y-6 p-5 sm:p-8">
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-5" aria-label="Synthèse du répertoire">
        {groups.map((group) => <a key={group.key} href={`#directory-${group.key}`} onClick={() => { setSection("all"); setSearch(""); }} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm hover:border-blue-300"><p className="text-2xl font-bold text-navy">{group.entries.length}</p><p className="mt-1 text-sm text-slate-600">{group.title}</p></a>)}
      </section>
      <div className="rounded-xl border border-blue-100 bg-blue-50 p-4 text-sm text-blue-900">
        <p className="font-semibold">Référence fournie par la rédaction · 9 novembre 2026</p>
        <p className="mt-1">Source principale mentionnée : <a href="https://www.tvplusafrique.com/" target="_blank" rel="noreferrer" className="underline">TV+ Afrique</a> · <a href="https://www.tvplusafrique.com/index.php?page=emission" target="_blank" rel="noreferrer" className="underline">Nos émissions</a>.</p>
        <p className="mt-1">Les personnes recensées doivent être validées en interne avant de recevoir un compte, une émission ou une fonction dans la plateforme.</p>
      </div>
      <div className="flex flex-col gap-3 sm:flex-row">
        <label className="flex-1 text-sm font-semibold text-slate-700">Rechercher dans le répertoire<input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Nom, émission, rubrique, format…" className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-normal" /></label>
        <label className="text-sm font-semibold text-slate-700">Afficher<select value={section} onChange={(event) => setSection(event.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-normal"><option value="all">Tout le répertoire</option>{groups.map((group) => <option key={group.key} value={group.key}>{group.title}</option>)}</select></label>
      </div>
      <p role="status" className="text-sm text-slate-500">{total} référence{total > 1 ? "s" : ""} affichée{total > 1 ? "s" : ""}</p>
      {total === 0 && <p className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">Aucune référence ne correspond à votre recherche.</p>}
      {visible.filter((group) => group.entries.length > 0).map((group) => <section key={group.key} id={`directory-${group.key}`} className="scroll-mt-6 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 p-5"><h2 className="text-lg font-bold text-navy">{group.title}</h2><p className="mt-1 text-sm text-slate-500">{group.description}</p>
          {group.key === "shows" && <Link href="/production/conducteurs" className="mt-2 inline-block text-sm font-semibold text-blue-700 underline">Accéder aux conducteurs et aux éditions</Link>}
        </div>
        <ul className="grid divide-y divide-slate-100 sm:grid-cols-2">{group.entries.map((entry) => <li key={entry.name} className="p-5"><div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold text-navy">{entry.name}</h3>{group.key === "people" && <span className="rounded-full bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-800">À valider en interne</span>}</div><p className="mt-1 text-sm text-slate-600">{entry.description}</p>{entry.period && <p className="mt-2 text-xs text-slate-500">Période mentionnée : {entry.period}</p>}{entry.origin && <p className="mt-2 text-xs text-slate-500">{entry.origin}</p>}</li>)}</ul>
      </section>)}
    </div>
  </>;
}
