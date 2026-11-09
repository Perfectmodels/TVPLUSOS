export function ActivityChart({ title, description, values }: {
  title: string; description: string; values: { label: string; value: number; color?: string }[];
}) {
  const maximum = Math.max(1, ...values.map((entry) => entry.value));
  const total = values.reduce((sum, entry) => sum + entry.value, 0);
  return <figure className="min-w-0 rounded-xl border border-slate-200 bg-white p-5">
    <figcaption><h2 className="font-bold text-navy">{title}</h2><p className="mt-1 text-xs text-slate-500">{description}</p></figcaption>
    {total === 0 && <p className="mt-4 rounded-lg bg-slate-50 p-3 text-sm text-slate-600">Aucune activité enregistrée dans ce périmètre.</p>}
    <ul className="mt-4 space-y-3">{values.map((entry) => <li key={entry.label}>
      <div className="mb-1 flex items-center justify-between gap-3 text-sm"><span className="text-slate-600">{entry.label}</span><span className="font-bold tabular-nums text-navy">{entry.value.toLocaleString("fr-FR")}</span></div>
      <div aria-hidden="true" className="h-2.5 overflow-hidden rounded-full bg-slate-100"><div className={`h-full rounded-full ${entry.color ?? "bg-blue-600"}`} style={{ width: `${(entry.value / maximum) * 100}%` }} /></div>
    </li>)}</ul>
  </figure>;
}
