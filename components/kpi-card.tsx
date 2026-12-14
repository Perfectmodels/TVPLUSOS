import { AnimatedCount } from "./animated-count";
import { cn } from "@/lib/utils";

export function KpiCard({
  label, value, hint, tone = "default",
}: {
  label: string;
  value: string | number;
  hint?: string;
  tone?: "default" | "live" | "rec" | "alerte";
}) {
  const styles = {
    default: { value: "text-navy", accent: "bg-blue-500", surface: "bg-blue-50" },
    live: { value: "text-emerald-700", accent: "bg-emerald-500", surface: "bg-emerald-50" },
    rec: { value: "text-blue-700", accent: "bg-blue-600", surface: "bg-blue-50" },
    alerte: { value: "text-amber-700", accent: "bg-amber-500", surface: "bg-amber-50" },
  }[tone];
  const pending = value === "…" || value === "...";
  return (
    <section aria-label={label} aria-busy={pending} className="motion-rise-in motion-card relative min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-colors hover:border-blue-300 hover:shadow-md">
      <span aria-hidden="true" className={cn("absolute inset-x-0 top-0 h-1", styles.accent)} />
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-xs font-bold uppercase tracking-wide text-slate-600">{label}</h3>
        <span aria-hidden="true" className={cn("h-2.5 w-2.5 shrink-0 rounded-full", styles.accent)} />
      </div>
      {pending ? (
        <div role="status" className="mt-4 space-y-3">
          <div className={cn("h-9 w-24 animate-pulse rounded-lg", styles.surface)} />
          <span className="sr-only">Chargement de {label}</span>
        </div>
      ) : (
        <p className={cn("mt-3 text-3xl font-black tracking-tight tabular-nums sm:text-4xl", styles.value)}>{typeof value === "number" ? <AnimatedCount value={value}/> : value}</p>
      )}
      {hint && <p className="mt-2 text-xs leading-5 text-slate-500">{hint}</p>}
    </section>
  );
}
